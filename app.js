// app.js
// Servidor Express: sirve el sitio (carpeta public) y expone la API REST.
const path = require('path');
const express = require('express');
const pool = require('./conexion');

const app = express();
const PORT = process.env.PORT || 3000;

// express.json() lee el cuerpo de la petición en formato JSON y lo deja en req.body
app.use(express.json());
// Archivos estáticos: HTML, CSS, JS e imágenes
app.use(express.static(path.join(__dirname, 'public')));

/* ---------------------------------------------------------------
   Utilidades y validaciones
---------------------------------------------------------------- */
const CATEGORIAS = ['Pasteles', 'Cupcakes', 'Galletas', 'Brownies', 'Cheesecake', 'Pan dulce'];
const IMAGEN_VALIDA = /^(https?:\/\/[^\s]+|[\w\-./]+)\.(jpe?g|png|webp|gif|svg)$/i;
const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TIPOS_SOLICITUD = ['Pedido', 'Cotización', 'Pregunta', 'Otro'];

function esTextoVacio(valor) {
  return typeof valor !== 'string' || valor.trim() === '';
}

// Convierte el parámetro :id en un entero positivo (o null si no es válido)
function leerId(valor) {
  return /^\d+$/.test(valor) && Number(valor) > 0 ? Number(valor) : null;
}

// Comprueba que un texto sea una fecha real con formato AAAA-MM-DD
function esFechaValida(texto) {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const fecha = new Date(texto + 'T00:00:00Z');
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto;
}

// Revisa los datos de un producto. Devuelve { errores, datos }.
function validarProducto(body) {
  const errores = [];
  const { nombre, descripcion, categoria, precio, imagen, disponible, destacado } = body || {};

  if (esTextoVacio(nombre)) errores.push('El nombre es obligatorio y no puede contener solo espacios.');
  else if (nombre.trim().length > 120) errores.push('El nombre no puede exceder 120 caracteres.');

  if (esTextoVacio(descripcion)) errores.push('La descripción es obligatoria y no puede contener solo espacios.');
  else if (descripcion.trim().length > 500) errores.push('La descripción no puede exceder 500 caracteres.');

  let categoriaNormalizada = '';
  if (esTextoVacio(categoria)) {
    errores.push('La categoría es obligatoria y no puede contener solo espacios.');
  } else {
    categoriaNormalizada = CATEGORIAS.find(c => c.toLowerCase() === categoria.trim().toLowerCase());
    if (!categoriaNormalizada) errores.push(`La categoría debe ser una de: ${CATEGORIAS.join(', ')}.`);
  }

  const precioNumero = typeof precio === 'string' ? Number(precio.trim()) : precio;
  if (precio === undefined || precio === null || precio === '' ||
      typeof precioNumero !== 'number' || !Number.isFinite(precioNumero)) {
    errores.push('El precio es obligatorio y debe ser un número válido.');
  } else if (precioNumero <= 0) {
    errores.push('El precio debe ser mayor que cero.');
  } else if (precioNumero > 99999999.99) {
    errores.push('El precio es demasiado grande.');
  }

  let imagenLimpia = null;
  if (imagen !== undefined && imagen !== null && String(imagen).trim() !== '') {
    imagenLimpia = String(imagen).trim();
    if (imagenLimpia.length > 255 || imagenLimpia.includes('..') || !IMAGEN_VALIDA.test(imagenLimpia)) {
      errores.push('La imagen debe ser un archivo o ruta válida (.jpg, .jpeg, .png, .webp, .gif o .svg).');
    }
  }

  if (disponible !== undefined && typeof disponible !== 'boolean') errores.push('La disponibilidad debe ser verdadero o falso.');
  if (destacado !== undefined && typeof destacado !== 'boolean') errores.push('El campo destacado debe ser verdadero o falso.');

  return {
    errores,
    datos: {
      nombre: typeof nombre === 'string' ? nombre.trim() : '',
      descripcion: typeof descripcion === 'string' ? descripcion.trim() : '',
      categoria: categoriaNormalizada,
      precio: Math.round(precioNumero * 100) / 100,
      imagen: imagenLimpia,
      disponible: disponible === undefined ? true : disponible,
      destacado: destacado === undefined ? false : destacado
    }
  };
}

// Revisa los datos de una promoción. Devuelve { errores, datos }.
function validarPromocion(body) {
  const errores = [];
  const { titulo, descripcion, condiciones, fecha_inicio, fecha_fin, activa } = body || {};

  if (esTextoVacio(titulo)) errores.push('El título es obligatorio.');
  else if (titulo.trim().length > 120) errores.push('El título no puede exceder 120 caracteres.');

  if (esTextoVacio(descripcion)) errores.push('La descripción es obligatoria.');
  else if (descripcion.trim().length > 300) errores.push('La descripción no puede exceder 300 caracteres.');

  let condicionesLimpias = null;
  if (condiciones !== undefined && condiciones !== null && String(condiciones).trim() !== '') {
    condicionesLimpias = String(condiciones).trim();
    if (condicionesLimpias.length > 300) errores.push('Las condiciones no pueden exceder 300 caracteres.');
  }

  const inicioOk = esFechaValida(fecha_inicio);
  const finOk = esFechaValida(fecha_fin);
  if (!inicioOk) errores.push('La fecha de inicio es obligatoria y debe tener formato AAAA-MM-DD.');
  if (!finOk) errores.push('La fecha de fin es obligatoria y debe tener formato AAAA-MM-DD.');
  if (inicioOk && finOk && fecha_fin < fecha_inicio) errores.push('La fecha de fin no puede ser anterior a la fecha de inicio.');

  if (activa !== undefined && typeof activa !== 'boolean') errores.push('El campo activa debe ser verdadero o falso.');

  return {
    errores,
    datos: {
      titulo: typeof titulo === 'string' ? titulo.trim() : '',
      descripcion: typeof descripcion === 'string' ? descripcion.trim() : '',
      condiciones: condicionesLimpias,
      fecha_inicio,
      fecha_fin,
      activa: activa === undefined ? true : activa
    }
  };
}

// MySQL devuelve BOOLEAN como 0/1: lo convertimos a true/false para el frontend
function formatearProducto(fila) {
  return { ...fila, disponible: Boolean(fila.disponible), destacado: Boolean(fila.destacado) };
}
function formatearPromocion(fila) {
  const resultado = { ...fila, activa: Boolean(fila.activa) };
  if (fila.vigente !== undefined) resultado.vigente = Boolean(fila.vigente);
  return resultado;
}

/* ---------------------------------------------------------------
   Rutas CRUD de productos
---------------------------------------------------------------- */

// GET /productos -> consultar todos. Filtros opcionales por la URL:
//   ?buscar=texto      busca en el nombre o en la categoría
//   ?disponible=true   solo productos disponibles
//   ?destacado=true    solo productos destacados
app.get('/productos', async (req, res) => {
  try {
    const condiciones = [];
    const valores = [];

    const buscar = String(req.query.buscar || '').trim().slice(0, 60);
    if (buscar !== '') {
      condiciones.push('(nombre LIKE ? OR categoria LIKE ?)');
      valores.push(`%${buscar}%`, `%${buscar}%`);
    }
    if (req.query.disponible === 'true') condiciones.push('disponible = TRUE');
    if (req.query.destacado === 'true') condiciones.push('destacado = TRUE');

    const where = condiciones.length > 0 ? 'WHERE ' + condiciones.join(' AND ') : '';
    const [filas] = await pool.query(`SELECT * FROM productos ${where} ORDER BY id`, valores);
    res.status(200).json(filas.map(formatearProducto));
  } catch (error) {
    console.error('Error al consultar productos:', error.message);
    res.status(500).json({ error: 'No se pudieron consultar los productos.' });
  }
});

// GET /productos/:id -> consultar uno
app.get('/productos/:id', async (req, res) => {
  const id = leerId(req.params.id);
  if (id === null) return res.status(400).json({ error: 'El identificador debe ser un número entero positivo.' });

  try {
    const [filas] = await pool.query('SELECT * FROM productos WHERE id = ?', [id]);
    if (filas.length === 0) return res.status(404).json({ error: `No existe un producto con id ${id}.` });
    res.status(200).json(formatearProducto(filas[0]));
  } catch (error) {
    console.error('Error al buscar el producto:', error.message);
    res.status(500).json({ error: 'No se pudo consultar el producto.' });
  }
});

// POST /productos -> registrar
app.post('/productos', async (req, res) => {
  const { errores, datos } = validarProducto(req.body);
  if (errores.length > 0) return res.status(400).json({ error: 'Datos no válidos.', detalles: errores });

  try {
    const [resultado] = await pool.query(
      'INSERT INTO productos (nombre, descripcion, categoria, precio, imagen, disponible, destacado) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [datos.nombre, datos.descripcion, datos.categoria, datos.precio, datos.imagen, datos.disponible, datos.destacado]
    );
    res.status(201).json({ mensaje: 'Producto registrado correctamente.', producto: { id: resultado.insertId, ...datos } });
  } catch (error) {
    console.error('Error al registrar el producto:', error.message);
    res.status(500).json({ error: 'No se pudo registrar el producto.' });
  }
});

// PUT /productos/:id -> actualizar
app.put('/productos/:id', async (req, res) => {
  const id = leerId(req.params.id);
  if (id === null) return res.status(400).json({ error: 'El identificador debe ser un número entero positivo.' });

  const { errores, datos } = validarProducto(req.body);
  if (errores.length > 0) return res.status(400).json({ error: 'Datos no válidos.', detalles: errores });

  try {
    const [existe] = await pool.query('SELECT id FROM productos WHERE id = ?', [id]);
    if (existe.length === 0) return res.status(404).json({ error: `No existe un producto con id ${id}.` });

    await pool.query(
      'UPDATE productos SET nombre = ?, descripcion = ?, categoria = ?, precio = ?, imagen = ?, disponible = ?, destacado = ? WHERE id = ?',
      [datos.nombre, datos.descripcion, datos.categoria, datos.precio, datos.imagen, datos.disponible, datos.destacado, id]
    );
    res.status(200).json({ mensaje: 'Producto actualizado correctamente.', producto: { id, ...datos } });
  } catch (error) {
    console.error('Error al actualizar el producto:', error.message);
    res.status(500).json({ error: 'No se pudo actualizar el producto.' });
  }
});

// DELETE /productos/:id -> eliminar
app.delete('/productos/:id', async (req, res) => {
  const id = leerId(req.params.id);
  if (id === null) return res.status(400).json({ error: 'El identificador debe ser un número entero positivo.' });

  try {
    const [resultado] = await pool.query('DELETE FROM productos WHERE id = ?', [id]);
    if (resultado.affectedRows === 0) return res.status(404).json({ error: `No existe un producto con id ${id}.` });
    res.status(200).json({ mensaje: 'Producto eliminado correctamente.', id });
  } catch (error) {
    console.error('Error al eliminar el producto:', error.message);
    res.status(500).json({ error: 'No se pudo eliminar el producto.' });
  }
});

/* ---------------------------------------------------------------
   Rutas CRUD de promociones
---------------------------------------------------------------- */

// GET /promociones -> todas (para la administración), indicando si están vigentes hoy
app.get('/promociones', async (req, res) => {
  try {
    const [filas] = await pool.query(
      `SELECT *, (activa = TRUE AND CURDATE() BETWEEN fecha_inicio AND fecha_fin) AS vigente
       FROM promociones ORDER BY fecha_inicio DESC, id DESC`
    );
    res.status(200).json(filas.map(formatearPromocion));
  } catch (error) {
    console.error('Error al consultar promociones:', error.message);
    res.status(500).json({ error: 'No se pudieron consultar las promociones.' });
  }
});

// GET /promociones/activas -> solo las vigentes hoy (para el sitio público)
// Debe ir ANTES de /promociones/:id para que "activas" no se tome como un id
app.get('/promociones/activas', async (req, res) => {
  try {
    const [filas] = await pool.query(
      `SELECT * FROM promociones
       WHERE activa = TRUE AND CURDATE() BETWEEN fecha_inicio AND fecha_fin
       ORDER BY fecha_fin ASC, id ASC`
    );
    res.status(200).json(filas.map(formatearPromocion));
  } catch (error) {
    console.error('Error al consultar promociones activas:', error.message);
    res.status(500).json({ error: 'No se pudieron consultar las promociones.' });
  }
});

// GET /promociones/:id -> consultar una
app.get('/promociones/:id', async (req, res) => {
  const id = leerId(req.params.id);
  if (id === null) return res.status(400).json({ error: 'El identificador debe ser un número entero positivo.' });

  try {
    const [filas] = await pool.query('SELECT * FROM promociones WHERE id = ?', [id]);
    if (filas.length === 0) return res.status(404).json({ error: `No existe una promoción con id ${id}.` });
    res.status(200).json(formatearPromocion(filas[0]));
  } catch (error) {
    console.error('Error al buscar la promoción:', error.message);
    res.status(500).json({ error: 'No se pudo consultar la promoción.' });
  }
});

// POST /promociones -> registrar
app.post('/promociones', async (req, res) => {
  const { errores, datos } = validarPromocion(req.body);
  if (errores.length > 0) return res.status(400).json({ error: 'Datos no válidos.', detalles: errores });

  try {
    const [resultado] = await pool.query(
      'INSERT INTO promociones (titulo, descripcion, condiciones, fecha_inicio, fecha_fin, activa) VALUES (?, ?, ?, ?, ?, ?)',
      [datos.titulo, datos.descripcion, datos.condiciones, datos.fecha_inicio, datos.fecha_fin, datos.activa]
    );
    res.status(201).json({ mensaje: 'Promoción registrada correctamente.', promocion: { id: resultado.insertId, ...datos } });
  } catch (error) {
    console.error('Error al registrar la promoción:', error.message);
    res.status(500).json({ error: 'No se pudo registrar la promoción.' });
  }
});

// PUT /promociones/:id -> actualizar
app.put('/promociones/:id', async (req, res) => {
  const id = leerId(req.params.id);
  if (id === null) return res.status(400).json({ error: 'El identificador debe ser un número entero positivo.' });

  const { errores, datos } = validarPromocion(req.body);
  if (errores.length > 0) return res.status(400).json({ error: 'Datos no válidos.', detalles: errores });

  try {
    const [existe] = await pool.query('SELECT id FROM promociones WHERE id = ?', [id]);
    if (existe.length === 0) return res.status(404).json({ error: `No existe una promoción con id ${id}.` });

    await pool.query(
      'UPDATE promociones SET titulo = ?, descripcion = ?, condiciones = ?, fecha_inicio = ?, fecha_fin = ?, activa = ? WHERE id = ?',
      [datos.titulo, datos.descripcion, datos.condiciones, datos.fecha_inicio, datos.fecha_fin, datos.activa, id]
    );
    res.status(200).json({ mensaje: 'Promoción actualizada correctamente.', promocion: { id, ...datos } });
  } catch (error) {
    console.error('Error al actualizar la promoción:', error.message);
    res.status(500).json({ error: 'No se pudo actualizar la promoción.' });
  }
});

// DELETE /promociones/:id -> eliminar
app.delete('/promociones/:id', async (req, res) => {
  const id = leerId(req.params.id);
  if (id === null) return res.status(400).json({ error: 'El identificador debe ser un número entero positivo.' });

  try {
    const [resultado] = await pool.query('DELETE FROM promociones WHERE id = ?', [id]);
    if (resultado.affectedRows === 0) return res.status(404).json({ error: `No existe una promoción con id ${id}.` });
    res.status(200).json({ mensaje: 'Promoción eliminada correctamente.', id });
  } catch (error) {
    console.error('Error al eliminar la promoción:', error.message);
    res.status(500).json({ error: 'No se pudo eliminar la promoción.' });
  }
});

/* ---------------------------------------------------------------
   Formulario de contacto: valida y guarda la solicitud en MySQL
---------------------------------------------------------------- */
app.post('/contacto', async (req, res) => {
  const { nombre, correo, telefono, tipo, mensaje } = req.body || {};
  const errores = [];

  if (esTextoVacio(nombre)) errores.push('El nombre es obligatorio.');
  else if (nombre.trim().length > 120) errores.push('El nombre no puede exceder 120 caracteres.');
  if (esTextoVacio(correo) || !CORREO_VALIDO.test(correo.trim())) errores.push('Escribe un correo con formato válido, por ejemplo nombre@correo.com.');
  const telefonoLimpio = telefono === undefined || telefono === null ? '' : String(telefono).trim();
  if (telefonoLimpio !== '' && !/^[0-9+\s()-]{7,20}$/.test(telefonoLimpio)) {
    errores.push('El teléfono solo puede contener números, espacios, +, - y paréntesis (7 a 20 caracteres).');
  }
  if (esTextoVacio(tipo) || !TIPOS_SOLICITUD.includes(tipo)) errores.push(`Elige un tipo de solicitud: ${TIPOS_SOLICITUD.join(', ')}.`);
  if (esTextoVacio(mensaje)) errores.push('El mensaje es obligatorio.');
  else if (mensaje.trim().length < 10) errores.push('El mensaje debe tener al menos 10 caracteres.');
  else if (mensaje.trim().length > 1000) errores.push('El mensaje no puede exceder 1000 caracteres.');

  if (errores.length > 0) return res.status(400).json({ error: 'Datos no válidos.', detalles: errores });

  try {
    const [resultado] = await pool.query(
      'INSERT INTO contactos (nombre, correo, telefono, tipo, mensaje) VALUES (?, ?, ?, ?, ?)',
      [nombre.trim(), correo.trim(), telefonoLimpio === '' ? null : telefonoLimpio, tipo, mensaje.trim()]
    );
    res.status(201).json({ mensaje: `¡Gracias, ${nombre.trim()}! Recibimos tu mensaje y te responderemos pronto.`, id: resultado.insertId });
  } catch (error) {
    console.error('Error al guardar la solicitud de contacto:', error.message);
    res.status(500).json({ error: 'No se pudo guardar tu mensaje. Inténtalo de nuevo más tarde.' });
  }
});

// Cualquier otra ruta que no exista responde 404 en formato JSON
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada.' });
});

// JSON mal formado en el cuerpo de la petición -> 400
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'El cuerpo de la petición no es un JSON válido.' });
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor.' });
});


app.listen(PORT, () => console.log(`Dulce Horno disponible en http://localhost:${PORT}`));
