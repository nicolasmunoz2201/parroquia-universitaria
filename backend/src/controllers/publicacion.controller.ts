import { Request, Response } from "express";
import * as publicacionService from "../services/publicacion.service";
import * as organismoService from "../services/organismo.service";
import { eliminarArchivos, eliminarFotosGuardadas, urlDeFoto } from "../middlewares/upload.middleware";
import { separarFotos } from "../utils/fotos";
import { MAX_FOTOS_POR_PUBLICACION } from "../constants/archivos";

function puedeGestionarOrganismo(usuario: Request["usuario"], organismoId: string) {
  return usuario?.rol === "ADMINISTRADOR" || usuario?.organismoId === organismoId;
}

export async function listar(req: Request, res: Response) {
  const soloOrganismosActivos = req.query.activos === "true";
  const publicaciones = await publicacionService.listarPublicaciones({ soloOrganismosActivos });
  res.json(publicaciones);
}

export async function crear(req: Request, res: Response) {
  const archivos = (req.files as Express.Multer.File[] | undefined) ?? [];
  const { titulo, contenido, organismoId } = req.body;
  if (!titulo || !contenido || typeof organismoId !== "string" || !organismoId) {
    eliminarArchivos(archivos);
    res.status(400).json({ message: "titulo, contenido y organismoId son requeridos" });
    return;
  }

  if (!puedeGestionarOrganismo(req.usuario, organismoId)) {
    eliminarArchivos(archivos);
    res.status(403).json({ message: "Solo puedes publicar para tu propio organismo" });
    return;
  }

  const organismo = await organismoService.obtenerOrganismo(organismoId);
  if (!organismo) {
    eliminarArchivos(archivos);
    res.status(400).json({ message: "El organismo seleccionado no existe" });
    return;
  }
  if (!organismo.activo) {
    eliminarArchivos(archivos);
    res.status(400).json({ message: "No se puede publicar en un organismo desactivado" });
    return;
  }

  const imagenes = archivos.map(urlDeFoto);

  try {
    const publicacion = await publicacionService.crearPublicacion({
      titulo,
      contenido,
      imagenes,
      autorId: req.usuario!.id,
      organismoId,
    });
    res.status(201).json(publicacion);
  } catch (error) {
    eliminarArchivos(archivos);
    throw error;
  }
}

export async function actualizar(req: Request, res: Response) {
  const archivos = (req.files as Express.Multer.File[] | undefined) ?? [];
  const existente = await publicacionService.obtenerPublicacion(req.params.id as string);
  if (!existente) {
    eliminarArchivos(archivos);
    res.status(404).json({ message: "Publicacion no encontrada" });
    return;
  }

  if (!puedeGestionarOrganismo(req.usuario, existente.organismo.id)) {
    eliminarArchivos(archivos);
    res.status(403).json({ message: "Solo puedes editar publicaciones de tu propio organismo" });
    return;
  }

  const separacion = separarFotos(existente.imagenes, req.body?.fotosConservar);
  if ("error" in separacion) {
    eliminarArchivos(archivos);
    res.status(400).json({ message: separacion.error });
    return;
  }
  const imagenes = [...separacion.idsConservar, ...archivos.map(urlDeFoto)];
  if (imagenes.length > MAX_FOTOS_POR_PUBLICACION) {
    eliminarArchivos(archivos);
    res.status(400).json({ message: `Una publicacion puede tener hasta ${MAX_FOTOS_POR_PUBLICACION} fotos` });
    return;
  }

  const { titulo, contenido } = req.body;
  try {
    const publicacion = await publicacionService.actualizarPublicacion(req.params.id as string, {
      ...(titulo ? { titulo } : {}),
      ...(contenido ? { contenido } : {}),
      imagenes,
    });

    eliminarFotosGuardadas(separacion.idsQuitar);

    res.json(publicacion);
  } catch (error) {
    eliminarArchivos(archivos);
    throw error;
  }
}

export async function eliminar(req: Request, res: Response) {
  const publicacion = await publicacionService.obtenerPublicacion(req.params.id as string);
  if (!publicacion) {
    res.status(404).json({ message: "Publicacion no encontrada" });
    return;
  }

  if (!puedeGestionarOrganismo(req.usuario, publicacion.organismo.id)) {
    res.status(403).json({ message: "Solo puedes eliminar publicaciones de tu propio organismo" });
    return;
  }

  await publicacionService.eliminarPublicacion(req.params.id as string);
  eliminarFotosGuardadas(publicacion.imagenes);

  res.status(204).send();
}
