import fs from "fs";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../../app";
import prisma from "../../config/prisma";

const SUFIJO = Date.now();
const FOTO_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const publicacionesCreadas: string[] = [];
let tokenAdmin = "";
let organismoId = "";

function rutaDeFoto(url: string) {
  return path.join(__dirname, "../../../uploads", path.basename(url));
}

function crearConDosFotos(titulo: string) {
  return request(app)
    .post("/api/publicaciones")
    .set("Authorization", `Bearer ${tokenAdmin}`)
    .field("titulo", titulo)
    .field("contenido", "Noticia de prueba")
    .field("organismoId", organismoId)
    .attach("imagenes", FOTO_PNG, { filename: "uno.png", contentType: "image/png" })
    .attach("imagenes", FOTO_PNG, { filename: "dos.png", contentType: "image/png" });
}

describe("Fotos de las publicaciones - Prueba de Integración", () => {
  beforeAll(async () => {
    const admin = await request(app)
      .post("/api/auth/login")
      .send({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
    tokenAdmin = admin.body.token;
    const organismo = await request(app)
      .post("/api/organismos")
      .set("Authorization", `Bearer ${tokenAdmin}`)
      .send({ nombre: `Organismo fotos ${SUFIJO}`, descripcion: "Organismo de prueba" });
    organismoId = organismo.body.id;
  });

  afterAll(async () => {
    for (const id of publicacionesCreadas) {
      await request(app).delete(`/api/publicaciones/${id}`).set("Authorization", `Bearer ${tokenAdmin}`);
    }
    await prisma.organismo.deleteMany({ where: { id: organismoId } });
    await prisma.$disconnect();
  });

  it("debe editar las fotos de una publicación: conservar una, quitar otra y sumar una nueva", async () => {
    const creada = await crearConDosFotos(`Noticia con fotos ${SUFIJO}`);
    publicacionesCreadas.push(creada.body.id);
    const [conservar, quitar] = creada.body.imagenes as [string, string];

    const editada = await request(app)
      .put(`/api/publicaciones/${creada.body.id}`)
      .set("Authorization", `Bearer ${tokenAdmin}`)
      .field("titulo", `Noticia con fotos ${SUFIJO}`)
      .field("contenido", "Noticia de prueba")
      .field("fotosConservar", JSON.stringify([conservar]))
      .attach("imagenes", FOTO_PNG, { filename: "tres.png", contentType: "image/png" });

    expect(creada.statusCode).toBe(201);
    expect(editada.statusCode).toBe(200);
    expect(editada.body.imagenes).toHaveLength(2);
    expect(editada.body.imagenes).toContain(conservar);
    expect(editada.body.imagenes).not.toContain(quitar);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(fs.existsSync(rutaDeFoto(conservar))).toBe(true);
    expect(fs.existsSync(rutaDeFoto(quitar))).toBe(false);
  });

  it("debe rechazar con status 400 una edición que deja más de 3 fotos", async () => {
    const creada = await crearConDosFotos(`Noticia llena ${SUFIJO}`);
    publicacionesCreadas.push(creada.body.id);

    const editada = await request(app)
      .put(`/api/publicaciones/${creada.body.id}`)
      .set("Authorization", `Bearer ${tokenAdmin}`)
      .field("fotosConservar", JSON.stringify(creada.body.imagenes))
      .attach("imagenes", FOTO_PNG, { filename: "tres.png", contentType: "image/png" })
      .attach("imagenes", FOTO_PNG, { filename: "cuatro.png", contentType: "image/png" });
    const guardada = await prisma.publicacion.findUnique({ where: { id: creada.body.id } });

    expect(editada.statusCode).toBe(400);
    expect(guardada?.imagenes).toEqual(creada.body.imagenes);
  });
});
