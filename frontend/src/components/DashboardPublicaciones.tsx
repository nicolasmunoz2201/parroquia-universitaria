import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  crearPublicacion,
  actualizarPublicacion,
  eliminarPublicacion,
} from "../services/publicacion.service";
import type { Publicacion } from "../services/publicacion.service";
import type { Usuario } from "../services/auth.service";
import { usePublicaciones } from "../hooks/usePublicaciones";
import { useOrganismos } from "../hooks/useOrganismos";
import { useToast } from "../context/toast";
import ConfirmarAccion from "./ConfirmarAccion";
import SelectorFotos from "./SelectorFotos";
import type { FotoActual, FotoNueva } from "./SelectorFotos";
import { MAX_FOTOS_POR_PUBLICACION } from "../constants/archivos";

interface Props {
  usuario: Usuario;
}

export default function DashboardPublicaciones({ usuario }: Props) {
  const esAdmin = usuario.rol === "ADMINISTRADOR";
  const { mostrarToast } = useToast();

  const {
    publicaciones,
    error: errorCarga,
    recargar: recargarPublicaciones,
  } = usePublicaciones();
  const { organismos } = useOrganismos({ soloActivos: true });

  const [editando, setEditando] = useState<Publicacion | null>(null);
  const [titulo, setTitulo] = useState("");
  const [contenido, setContenido] = useState("");
  const [organismoId, setOrganismoId] = useState(usuario.organismoId ?? "");
  const [fotosActuales, setFotosActuales] = useState<FotoActual[]>([]);
  const [fotosNuevas, setFotosNuevas] = useState<FotoNueva[]>([]);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errorEliminar, setErrorEliminar] = useState("");
  const [porEliminar, setPorEliminar] = useState<Publicacion | null>(null);
  const [confirmandoEnvio, setConfirmandoEnvio] = useState(false);
  const fotosNuevasRef = useRef<FotoNueva[]>([]);

  useEffect(() => {
    fotosNuevasRef.current = fotosNuevas;
  }, [fotosNuevas]);

  useEffect(() => () => fotosNuevasRef.current.forEach((foto) => URL.revokeObjectURL(foto.vistaPrevia)), []);

  const publicacionesGestionables = publicaciones.filter(
    (pub) => esAdmin || pub.organismo.id === usuario.organismoId
  );

  function handleQuitarImagenes() {
    fotosNuevas.forEach((foto) => URL.revokeObjectURL(foto.vistaPrevia));
    setFotosNuevas([]);
    setFotosActuales([]);
  }

  function handleEditar(pub: Publicacion) {
    setEditando(pub);
    setTitulo(pub.titulo);
    setContenido(pub.contenido);
    setOrganismoId(pub.organismo.id);
    handleQuitarImagenes();
    setFotosActuales(pub.imagenes.map((url) => ({ id: url, url })));
    setError("");
  }

  function handleCancelarEdicion() {
    setEditando(null);
    setTitulo("");
    setContenido("");
    setOrganismoId(usuario.organismoId ?? "");
    handleQuitarImagenes();
    setError("");
  }

  const organismoDestino = esAdmin ? organismoId : usuario.organismoId;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    if (!editando && !organismoDestino) {
      setError("Selecciona un organismo");
      return;
    }

    setConfirmandoEnvio(true);
  }

  async function enviarPublicacion() {
    const formData = new FormData();
    formData.append("titulo", titulo);
    formData.append("contenido", contenido);
    fotosNuevas.forEach((foto) => formData.append("imagenes", foto.archivo));
    if (editando) {
      formData.append("fotosConservar", JSON.stringify(fotosActuales.map((foto) => foto.id)));
    } else if (organismoDestino) {
      formData.append("organismoId", organismoDestino);
    }

    setEnviando(true);
    try {
      if (editando) {
        await actualizarPublicacion(editando.id, formData);
        mostrarToast("Publicacion actualizada con exito");
      } else {
        await crearPublicacion(formData);
        mostrarToast("Publicacion creada con exito");
      }
      setEditando(null);
      setTitulo("");
      setContenido("");
      handleQuitarImagenes();
      await recargarPublicaciones();
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : "Error al guardar la publicacion";
      setError(mensaje);
      mostrarToast(mensaje, "error");
    } finally {
      setEnviando(false);
    }
  }

  async function handleEliminar(id: string) {
    setErrorEliminar("");
    try {
      await eliminarPublicacion(id);
      if (editando?.id === id) handleCancelarEdicion();
      mostrarToast("Publicacion eliminada con exito");
      await recargarPublicaciones();
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : "No se pudo eliminar la publicacion";
      setErrorEliminar(mensaje);
      mostrarToast(mensaje, "error");
    }
  }

  return (
    <div className="gestion-publicaciones">
      <h1>Gestionar publicaciones</h1>

      {errorCarga && <p className="login-error">{errorCarga}</p>}

      <form className="publicacion-form" onSubmit={handleSubmit}>
        <h2>{editando ? "Editar publicacion" : "Nueva publicacion"}</h2>

        <label htmlFor="titulo">Titulo</label>
        <input id="titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} required />

        <label htmlFor="contenido">Descripcion</label>
        <textarea
          id="contenido"
          value={contenido}
          onChange={(e) => setContenido(e.target.value)}
          required
        />

        {esAdmin &&
          (editando ? (
            <p className="organismo-fijo">Organismo: {editando.organismo.nombre}</p>
          ) : (
            <>
              <label htmlFor="organismo">Organismo</label>
              <select
                id="organismo"
                value={organismoId}
                onChange={(e) => setOrganismoId(e.target.value)}
                required
              >
                <option value="">Selecciona un organismo</option>
                {organismos.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.nombre}
                  </option>
                ))}
              </select>
            </>
          ))}

        <label htmlFor="imagen">Fotos</label>
        {editando && (
          <p className="imagenes-actuales-hint">
            Quita con la × las fotos que no quieras y agrega las nuevas. Se guarda exactamente lo que ves aquí.
          </p>
        )}
        <SelectorFotos
          id="imagen"
          maximo={MAX_FOTOS_POR_PUBLICACION}
          actuales={fotosActuales}
          nuevas={fotosNuevas}
          onQuitarActual={(id) => setFotosActuales(fotosActuales.filter((foto) => foto.id !== id))}
          onCambiarNuevas={setFotosNuevas}
          onError={setError}
        />

        {error && <p className="login-error">{error}</p>}

        <div className="acciones-formulario">
          <button type="submit" className="boton boton-principal boton-formulario" disabled={enviando}>
            {enviando ? "Guardando..." : editando ? "Guardar cambios" : "Publicar"}
          </button>
          {editando && (
            <button type="button" className="boton boton-secundario boton-formulario"
              onClick={handleCancelarEdicion}
            >
              Cancelar
            </button>
          )}
        </div>
      </form>

      {errorEliminar && <p className="login-error">{errorEliminar}</p>}

      <ul className="publicaciones-lista">
        {publicacionesGestionables.map((pub) => (
          <li key={pub.id}>
            <span>
              <strong>{pub.titulo}</strong> — {pub.organismo.nombre}
            </span>
            <span className="acciones-organismo">
              <button className="boton boton-secundario boton-chico" onClick={() => handleEditar(pub)}>
                Editar
              </button>
              <button className="boton boton-peligro-borde boton-chico" onClick={() => setPorEliminar(pub)}>
                Eliminar
              </button>
            </span>
          </li>
        ))}
        {publicacionesGestionables.length === 0 && <li>No hay publicaciones todavia.</li>}
      </ul>

      {confirmandoEnvio && (
        <ConfirmarAccion
          titulo={editando ? "Guardar cambios" : "Publicar"}
          mensaje={
            editando
              ? `¿Guardar los cambios de "${titulo.trim()}"?`
              : `¿Publicar "${titulo.trim()}"${
                  fotosNuevas.length > 0 ? ` con ${fotosNuevas.length} foto(s)` : " sin fotos"
                }?`
          }
          textoConfirmar={editando ? "Guardar" : "Publicar"}
          onConfirmar={() => {
            setConfirmandoEnvio(false);
            enviarPublicacion();
          }}
          onCancelar={() => setConfirmandoEnvio(false)}
        />
      )}

      {porEliminar && (
        <ConfirmarAccion
          titulo="Eliminar publicacion"
          mensaje={`¿Seguro que quieres eliminar "${porEliminar.titulo}"? Esta accion no se puede deshacer.`}
          textoConfirmar="Eliminar"
          peligro
          onConfirmar={() => {
            setPorEliminar(null);
            handleEliminar(porEliminar.id);
          }}
          onCancelar={() => setPorEliminar(null)}
        />
      )}
    </div>
  );
}
