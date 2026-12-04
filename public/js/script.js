// script.js
// Lógica del frontend de Dulce Horno. Se comunica con el servidor mediante Fetch API.

/* ---------------------------------------------------------------
   Utilidades generales
---------------------------------------------------------------- */
const IMAGEN_VALIDA = /^(https?:\/\/[^\s]+|[\w\-./]+)\.(jpe?g|png|webp|gif|svg)$/i;
const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const formatoPrecio = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

// Evita que el texto escrito por el usuario se interprete como HTML
function escapar(texto) {
  const div = document.createElement('div');
  div.textContent = texto ?? '';
  return div.innerHTML;
}

// Ruta de la imagen de un producto (si no tiene, se usa una imagen por defecto)
function rutaImagen(imagen) {
  if (!imagen) return 'img/default.svg';
  return /^https?:\/\//i.test(imagen) ? imagen : `img/${imagen.replace(/^\/?img\//, '')}`;
}

// Convierte "2026-12-31" en "31 de diciembre de 2026"
function formatoFecha(texto) {
  if (!texto) return '';
  const [anio, mes, dia] = String(texto).slice(0, 10).split('-').map(Number);
  return new Date(anio, mes - 1, dia).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });
}

// Muestra un mensaje de confirmación o error dentro del contenedor indicado.
// detalles es una lista opcional de errores de validación.
function mostrarMensaje(texto, tipo = 'info', detalles = [], idContenedor = 'mensaje-admin') {
  const caja = document.getElementById(idContenedor);
  if (!caja) return;
  caja.className = `mensaje mensaje-${tipo}`;
  caja.innerHTML = escapar(texto);
  if (detalles.length > 0) {
    caja.innerHTML += '<ul>' + detalles.map(d => `<li>${escapar(d)}</li>`).join('') + '</ul>';
  }
  caja.classList.remove('oculto');
}

function ocultarMensaje(idContenedor = 'mensaje-admin') {
  const caja = document.getElementById(idContenedor);
  if (caja) caja.classList.add('oculto');
}

// Envía una petición al servidor y devuelve { ok, estado, datos }
async function pedir(url, opciones = {}) {
  try {
    const respuesta = await fetch(url, opciones);
    const datos = await respuesta.json().catch(() => ({}));
    return { ok: respuesta.ok, estado: respuesta.status, datos };
  } catch (error) {
    return { ok: false, estado: 0, datos: { error: 'No se pudo conectar con el servidor. Revisa que esté encendido.' } };
  }
}

/* ---------------------------------------------------------------
   Navegación (menú desplegable en móvil)
---------------------------------------------------------------- */
function iniciarNavegacion() {
  const boton = document.getElementById('nav-boton');
  const nav = document.getElementById('nav');
  if (!boton || !nav) return;
  boton.addEventListener('click', () => {
    const cerrado = nav.classList.toggle('cerrado');
    boton.setAttribute('aria-expanded', String(!cerrado));
  });
  // En pantallas grandes el menú siempre se muestra
  const ancha = window.matchMedia('(min-width: 721px)');
  const ajustar = () => { if (ancha.matches) nav.classList.remove('cerrado'); else nav.classList.add('cerrado'); };
  ancha.addEventListener('change', ajustar);
  ajustar();
}

/* ---------------------------------------------------------------
   Tarjetas de productos (Menú e Inicio)
---------------------------------------------------------------- */
function tarjetaProducto(p) {
  return `
    <article class="tarjeta">
      <img src="${escapar(rutaImagen(p.imagen))}" alt="${escapar(p.nombre)}" loading="lazy" onerror="this.onerror=null;this.src='img/default.svg'">
      <div class="tarjeta-cuerpo">
        <span class="categoria">${escapar(p.categoria)}${p.destacado ? ' <span class="insignia">Destacado</span>' : ''}</span>
        <h3>${escapar(p.nombre)}</h3>
        <p>${escapar(p.descripcion)}</p>
        <span class="etiqueta ${p.disponible ? 'etiqueta-si' : 'etiqueta-no'}">${p.disponible ? 'Disponible' : 'Agotado por ahora'}</span>
        <span class="precio">${formatoPrecio.format(p.precio)}</span>
      </div>
    </article>`;
}

/* ---------------------------------------------------------------
   Página Menú: catálogo público con buscador y filtro
---------------------------------------------------------------- */
// Lee el buscador y el filtro, pide los productos al servidor y los dibuja
async function mostrarMenu() {
  const lista = document.getElementById('lista-menu');
  if (!lista) return;

  const parametros = new URLSearchParams();
  const buscador = document.getElementById('buscador');
  const soloDisponibles = document.getElementById('solo-disponibles');
  if (buscador && buscador.value.trim() !== '') parametros.set('buscar', buscador.value.trim());
  if (soloDisponibles && soloDisponibles.checked) parametros.set('disponible', 'true');
  const consulta = parametros.toString();

  const { ok, datos } = await pedir('/productos' + (consulta ? `?${consulta}` : ''));
  if (!ok) {
    lista.innerHTML = '';
    mostrarMensaje(datos.error || 'No se pudo cargar el menú.', 'error', [], 'mensaje-menu');
    return;
  }
  if (datos.length === 0) {
    lista.innerHTML = '';
    const hayFiltros = consulta !== '';
    mostrarMensaje(hayFiltros ? 'No encontramos productos con esa búsqueda. Prueba con otro nombre o categoría.' : 'Por ahora no hay productos en el menú. Vuelve pronto.', 'info', [], 'mensaje-menu');
    return;
  }
  ocultarMensaje('mensaje-menu');
  lista.innerHTML = datos.map(tarjetaProducto).join('');
}

function iniciarMenu() {
  const formulario = document.getElementById('form-filtros');
  if (!formulario) return;
  let temporizador;
  // Busca mientras la persona escribe (con una pequeña pausa para no saturar el servidor)
  document.getElementById('buscador').addEventListener('input', () => {
    clearTimeout(temporizador);
    temporizador = setTimeout(mostrarMenu, 300);
  });
  document.getElementById('solo-disponibles').addEventListener('change', mostrarMenu);
  formulario.addEventListener('submit', evento => { evento.preventDefault(); mostrarMenu(); });
  document.getElementById('limpiar-filtros').addEventListener('click', () => {
    formulario.reset();
    mostrarMenu();
  });
  mostrarMenu();
}

/* ---------------------------------------------------------------
   Página Inicio: productos destacados
---------------------------------------------------------------- */
async function mostrarDestacados() {
  const lista = document.getElementById('lista-destacados');
  if (!lista) return;
  const { ok, datos } = await pedir('/productos?destacado=true&disponible=true');
  if (!ok || datos.length === 0) {
    document.getElementById('seccion-destacados').classList.add('oculto');
    return;
  }
  lista.innerHTML = datos.map(tarjetaProducto).join('');
}

/* ---------------------------------------------------------------
   Página Promociones: solo las vigentes según sus fechas
---------------------------------------------------------------- */
async function mostrarPromociones() {
  const lista = document.getElementById('lista-promociones');
  if (!lista) return;
  const { ok, datos } = await pedir('/promociones/activas');
  if (!ok) {
    mostrarMensaje(datos.error || 'No se pudieron cargar las promociones.', 'error', [], 'mensaje-promociones');
    return;
  }
  if (datos.length === 0) {
    mostrarMensaje('Por ahora no hay promociones vigentes. ¡Vuelve pronto!', 'info', [], 'mensaje-promociones');
    return;
  }
  lista.innerHTML = datos.map(p => `
    <article class="tarjeta promo"><div class="tarjeta-cuerpo">
      <span class="categoria">Válida hasta el ${escapar(formatoFecha(p.fecha_fin))}</span>
      <h3>${escapar(p.titulo)}</h3>
      <p>${escapar(p.descripcion)}</p>
      ${p.condiciones ? `<p class="condiciones">${escapar(p.condiciones)}</p>` : ''}
    </div></article>`).join('');
}

/* ---------------------------------------------------------------
   Administración de productos (CRUD)
---------------------------------------------------------------- */

// Lee los datos que hay en el formulario de productos
function leerFormulario() {
  return {
    nombre: document.getElementById('p-nombre').value,
    descripcion: document.getElementById('p-descripcion').value,
    categoria: document.getElementById('p-categoria').value,
    precio: document.getElementById('p-precio').value,
    imagen: document.getElementById('p-imagen').value.trim(),
    disponible: document.getElementById('p-disponible').checked,
    destacado: document.getElementById('p-destacado').checked
  };
}

// Validación en el navegador (el servidor repite estas reglas)
function validarFormulario(p) {
  const errores = [];
  if (p.nombre.trim() === '') errores.push('El nombre es obligatorio.');
  if (p.descripcion.trim() === '') errores.push('La descripción es obligatoria.');
  if (p.categoria.trim() === '') errores.push('Elige una categoría.');
  const precio = Number(p.precio);
  if (String(p.precio).trim() === '' || !Number.isFinite(precio)) errores.push('El precio debe ser un número válido.');
  else if (precio <= 0) errores.push('El precio debe ser mayor que cero.');
  if (p.imagen !== '' && !IMAGEN_VALIDA.test(p.imagen)) errores.push('La imagen debe ser un archivo válido (.jpg, .jpeg, .png, .webp, .gif o .svg).');
  return errores;
}

// Convierte los datos del formulario al formato JSON que espera el servidor
function armarProducto(p) {
  return {
    nombre: p.nombre.trim(),
    descripcion: p.descripcion.trim(),
    categoria: p.categoria,
    precio: Number(p.precio),
    imagen: p.imagen === '' ? null : p.imagen,
    disponible: p.disponible,
    destacado: p.destacado
  };
}

// GET /productos: recupera y muestra los productos en la tabla
async function consultarProductos() {
  const cuerpo = document.getElementById('tabla-productos');
  if (!cuerpo) return;
  const { ok, datos } = await pedir('/productos');
  if (!ok) {
    mostrarMensaje(datos.error || 'No se pudieron consultar los productos.', 'error');
    return;
  }
  if (datos.length === 0) {
    cuerpo.innerHTML = '<tr><td colspan="7">Aún no hay productos. Registra el primero con el formulario.</td></tr>';
    return;
  }
  cuerpo.innerHTML = datos.map(p => `
    <tr>
      <td>${p.id}</td>
      <td>${escapar(p.nombre)}</td>
      <td>${escapar(p.categoria)}</td>
      <td>${formatoPrecio.format(p.precio)}</td>
      <td><span class="etiqueta ${p.disponible ? 'etiqueta-si' : 'etiqueta-no'}">${p.disponible ? 'Sí' : 'No'}</span></td>
      <td>${p.destacado ? '★' : '—'}</td>
      <td><div class="acciones">
        <button type="button" class="boton boton-claro boton-pequeno" data-accion="editar" data-id="${p.id}">Editar</button>
        <button type="button" class="boton boton-peligro boton-pequeno" data-accion="eliminar" data-id="${p.id}">Eliminar</button>
      </div></td>
    </tr>`).join('');
}

// POST /productos: registra un producto nuevo
async function guardarProducto() {
  const datos = leerFormulario();
  const errores = validarFormulario(datos);
  if (errores.length > 0) return mostrarMensaje('Revisa los datos del formulario:', 'error', errores);

  const { ok, datos: respuesta } = await pedir('/productos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(armarProducto(datos))
  });
  if (!ok) return mostrarMensaje(respuesta.error || 'No se pudo registrar el producto.', 'error', respuesta.detalles || []);

  mostrarMensaje(`${respuesta.mensaje} (ID ${respuesta.producto.id})`, 'exito');
  limpiarFormulario(false);
  consultarProductos();
}

// GET /productos/:id: recupera un producto y lo pasa al formulario para editarlo
async function seleccionarProducto(id) {
  const { ok, datos } = await pedir(`/productos/${id}`);
  if (!ok) return mostrarMensaje(datos.error || 'No se pudo recuperar el producto.', 'error');

  document.getElementById('p-id').value = datos.id;
  document.getElementById('p-nombre').value = datos.nombre;
  document.getElementById('p-descripcion').value = datos.descripcion;
  document.getElementById('p-categoria').value = datos.categoria;
  document.getElementById('p-precio').value = datos.precio;
  document.getElementById('p-imagen').value = datos.imagen || '';
  document.getElementById('p-disponible').checked = datos.disponible;
  document.getElementById('p-destacado').checked = datos.destacado;
  document.getElementById('titulo-form').textContent = `Editar producto #${datos.id}`;
  document.getElementById('boton-guardar').textContent = 'Guardar cambios';
  document.getElementById('boton-cancelar').textContent = 'Cancelar edición';
  ocultarMensaje();
  document.getElementById('p-nombre').focus();
}

// PUT /productos/:id: envía las modificaciones del producto seleccionado
async function actualizarProducto() {
  const id = document.getElementById('p-id').value;
  const datos = leerFormulario();
  const errores = validarFormulario(datos);
  if (errores.length > 0) return mostrarMensaje('Revisa los datos del formulario:', 'error', errores);

  const { ok, datos: respuesta } = await pedir(`/productos/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(armarProducto(datos))
  });
  if (!ok) return mostrarMensaje(respuesta.error || 'No se pudo actualizar el producto.', 'error', respuesta.detalles || []);

  mostrarMensaje(`${respuesta.mensaje} (ID ${id})`, 'exito');
  limpiarFormulario(false);
  consultarProductos();
}

// DELETE /productos/:id: elimina un producto, previa confirmación
async function eliminarProducto(id) {
  if (!window.confirm(`¿Seguro que quieres eliminar el producto con ID ${id}? Esta acción no se puede deshacer.`)) return;

  const { ok, datos } = await pedir(`/productos/${id}`, { method: 'DELETE' });
  if (!ok) return mostrarMensaje(datos.error || 'No se pudo eliminar el producto.', 'error');

  mostrarMensaje(`${datos.mensaje} (ID ${id})`, 'exito');
  if (document.getElementById('p-id').value === String(id)) limpiarFormulario(false);
  consultarProductos();
}

// Deja el formulario vacío y en modo "registrar"
function limpiarFormulario(borrarMensaje = true) {
  const formulario = document.getElementById('form-producto');
  if (!formulario) return;
  formulario.reset();
  document.getElementById('p-id').value = '';
  document.getElementById('p-disponible').checked = true;
  document.getElementById('p-destacado').checked = false;
  document.getElementById('titulo-form').textContent = 'Registrar producto';
  document.getElementById('boton-guardar').textContent = 'Guardar producto';
  document.getElementById('boton-cancelar').textContent = 'Limpiar formulario';
  if (borrarMensaje) ocultarMensaje();
}

// GET /productos/:id desde el buscador por identificador
async function buscarPorId(evento) {
  evento.preventDefault();
  const destino = document.getElementById('resultado-busqueda');
  const id = document.getElementById('b-id').value.trim();
  if (!/^\d+$/.test(id) || Number(id) < 1) {
    destino.innerHTML = '<div class="mensaje mensaje-error">Escribe un identificador numérico mayor que cero.</div>';
    return;
  }
  const { ok, estado, datos } = await pedir(`/productos/${id}`);
  if (!ok) {
    const texto = estado === 404 ? `${datos.error} (Código HTTP 404)` : (datos.error || 'No se pudo consultar el producto.');
    destino.innerHTML = `<div class="mensaje mensaje-error">${escapar(texto)}</div>`;
    return;
  }
  destino.innerHTML = `
    <div class="mensaje mensaje-info">
      <strong>#${datos.id} · ${escapar(datos.nombre)}</strong><br>
      ${escapar(datos.categoria)} · ${formatoPrecio.format(datos.precio)} · ${datos.disponible ? 'Disponible' : 'No disponible'}${datos.destacado ? ' · Destacado' : ''}<br>
      ${escapar(datos.descripcion)}
    </div>`;
}

function iniciarAdministracion() {
  const formulario = document.getElementById('form-producto');
  if (!formulario) return;

  // Si hay un id guardado en el formulario se actualiza; si no, se registra uno nuevo
  formulario.addEventListener('submit', evento => {
    evento.preventDefault();
    if (document.getElementById('p-id').value) actualizarProducto();
    else guardarProducto();
  });
  document.getElementById('boton-cancelar').addEventListener('click', () => limpiarFormulario());
  document.getElementById('form-buscar').addEventListener('submit', buscarPorId);

  // Los botones Editar y Eliminar se crean dinámicamente: se escucha el clic en la tabla
  document.getElementById('tabla-productos').addEventListener('click', evento => {
    const boton = evento.target.closest('button[data-accion]');
    if (!boton) return;
    const id = boton.dataset.id;
    if (boton.dataset.accion === 'editar') seleccionarProducto(id);
    if (boton.dataset.accion === 'eliminar') eliminarProducto(id);
  });

  consultarProductos();
}

/* ---------------------------------------------------------------
   Administración de promociones (CRUD)
---------------------------------------------------------------- */
function leerFormularioPromo() {
  return {
    titulo: document.getElementById('pr-titulo').value,
    descripcion: document.getElementById('pr-descripcion').value,
    condiciones: document.getElementById('pr-condiciones').value,
    fecha_inicio: document.getElementById('pr-inicio').value,
    fecha_fin: document.getElementById('pr-fin').value,
    activa: document.getElementById('pr-activa').checked
  };
}

function validarPromo(p) {
  const errores = [];
  if (p.titulo.trim() === '') errores.push('El título es obligatorio.');
  if (p.descripcion.trim() === '') errores.push('La descripción es obligatoria.');
  if (p.fecha_inicio === '') errores.push('Elige la fecha de inicio.');
  if (p.fecha_fin === '') errores.push('Elige la fecha de fin.');
  if (p.fecha_inicio !== '' && p.fecha_fin !== '' && p.fecha_fin < p.fecha_inicio) errores.push('La fecha de fin no puede ser anterior a la de inicio.');
  return errores;
}

function armarPromo(p) {
  return {
    titulo: p.titulo.trim(),
    descripcion: p.descripcion.trim(),
    condiciones: p.condiciones.trim() === '' ? null : p.condiciones.trim(),
    fecha_inicio: p.fecha_inicio,
    fecha_fin: p.fecha_fin,
    activa: p.activa
  };
}

// GET /promociones: llena la tabla e indica si cada promoción está vigente hoy
async function consultarPromociones() {
  const cuerpo = document.getElementById('tabla-promociones');
  if (!cuerpo) return;
  const { ok, datos } = await pedir('/promociones');
  if (!ok) return mostrarMensaje(datos.error || 'No se pudieron consultar las promociones.', 'error', [], 'mensaje-promo');
  if (datos.length === 0) {
    cuerpo.innerHTML = '<tr><td colspan="5">Aún no hay promociones. Registra la primera.</td></tr>';
    return;
  }
  cuerpo.innerHTML = datos.map(p => {
    let estado = '<span class="etiqueta etiqueta-no">Fuera de fechas</span>';
    if (!p.activa) estado = '<span class="etiqueta etiqueta-no">Desactivada</span>';
    else if (p.vigente) estado = '<span class="etiqueta etiqueta-si">Vigente</span>';
    return `
    <tr>
      <td>${p.id}</td>
      <td>${escapar(p.titulo)}</td>
      <td>${escapar(p.fecha_inicio)}<br>a ${escapar(p.fecha_fin)}</td>
      <td>${estado}</td>
      <td><div class="acciones">
        <button type="button" class="boton boton-claro boton-pequeno" data-accion="editar-promo" data-id="${p.id}">Editar</button>
        <button type="button" class="boton boton-peligro boton-pequeno" data-accion="eliminar-promo" data-id="${p.id}">Eliminar</button>
      </div></td>
    </tr>`;
  }).join('');
}

// POST /promociones
async function guardarPromocion() {
  const datos = leerFormularioPromo();
  const errores = validarPromo(datos);
  if (errores.length > 0) return mostrarMensaje('Revisa los datos de la promoción:', 'error', errores, 'mensaje-promo');

  const { ok, datos: respuesta } = await pedir('/promociones', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(armarPromo(datos))
  });
  if (!ok) return mostrarMensaje(respuesta.error || 'No se pudo registrar la promoción.', 'error', respuesta.detalles || [], 'mensaje-promo');

  mostrarMensaje(`${respuesta.mensaje} (ID ${respuesta.promocion.id})`, 'exito', [], 'mensaje-promo');
  limpiarFormularioPromo(false);
  consultarPromociones();
}

// GET /promociones/:id: carga la promoción en el formulario
async function seleccionarPromocion(id) {
  const { ok, datos } = await pedir(`/promociones/${id}`);
  if (!ok) return mostrarMensaje(datos.error || 'No se pudo recuperar la promoción.', 'error', [], 'mensaje-promo');

  document.getElementById('pr-id').value = datos.id;
  document.getElementById('pr-titulo').value = datos.titulo;
  document.getElementById('pr-descripcion').value = datos.descripcion;
  document.getElementById('pr-condiciones').value = datos.condiciones || '';
  document.getElementById('pr-inicio').value = String(datos.fecha_inicio).slice(0, 10);
  document.getElementById('pr-fin').value = String(datos.fecha_fin).slice(0, 10);
  document.getElementById('pr-activa').checked = datos.activa;
  document.getElementById('titulo-form-promo').textContent = `Editar promoción #${datos.id}`;
  document.getElementById('boton-guardar-promo').textContent = 'Guardar cambios';
  document.getElementById('boton-cancelar-promo').textContent = 'Cancelar edición';
  ocultarMensaje('mensaje-promo');
  document.getElementById('pr-titulo').focus();
}

// PUT /promociones/:id
async function actualizarPromocion() {
  const id = document.getElementById('pr-id').value;
  const datos = leerFormularioPromo();
  const errores = validarPromo(datos);
  if (errores.length > 0) return mostrarMensaje('Revisa los datos de la promoción:', 'error', errores, 'mensaje-promo');

  const { ok, datos: respuesta } = await pedir(`/promociones/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(armarPromo(datos))
  });
  if (!ok) return mostrarMensaje(respuesta.error || 'No se pudo actualizar la promoción.', 'error', respuesta.detalles || [], 'mensaje-promo');

  mostrarMensaje(`${respuesta.mensaje} (ID ${id})`, 'exito', [], 'mensaje-promo');
  limpiarFormularioPromo(false);
  consultarPromociones();
}

// DELETE /promociones/:id
async function eliminarPromocion(id) {
  if (!window.confirm(`¿Seguro que quieres eliminar la promoción con ID ${id}?`)) return;
  const { ok, datos } = await pedir(`/promociones/${id}`, { method: 'DELETE' });
  if (!ok) return mostrarMensaje(datos.error || 'No se pudo eliminar la promoción.', 'error', [], 'mensaje-promo');

  mostrarMensaje(`${datos.mensaje} (ID ${id})`, 'exito', [], 'mensaje-promo');
  if (document.getElementById('pr-id').value === String(id)) limpiarFormularioPromo(false);
  consultarPromociones();
}

function limpiarFormularioPromo(borrarMensaje = true) {
  const formulario = document.getElementById('form-promo');
  if (!formulario) return;
  formulario.reset();
  document.getElementById('pr-id').value = '';
  document.getElementById('pr-activa').checked = true;
  document.getElementById('titulo-form-promo').textContent = 'Registrar promoción';
  document.getElementById('boton-guardar-promo').textContent = 'Guardar promoción';
  document.getElementById('boton-cancelar-promo').textContent = 'Limpiar formulario';
  if (borrarMensaje) ocultarMensaje('mensaje-promo');
}

function iniciarAdministracionPromos() {
  const formulario = document.getElementById('form-promo');
  if (!formulario) return;

  formulario.addEventListener('submit', evento => {
    evento.preventDefault();
    if (document.getElementById('pr-id').value) actualizarPromocion();
    else guardarPromocion();
  });
  document.getElementById('boton-cancelar-promo').addEventListener('click', () => limpiarFormularioPromo());

  document.getElementById('tabla-promociones').addEventListener('click', evento => {
    const boton = evento.target.closest('button[data-accion]');
    if (!boton) return;
    if (boton.dataset.accion === 'editar-promo') seleccionarPromocion(boton.dataset.id);
    if (boton.dataset.accion === 'eliminar-promo') eliminarPromocion(boton.dataset.id);
  });

  consultarPromociones();
}

/* ---------------------------------------------------------------
   Página Contacto
---------------------------------------------------------------- */
function iniciarContacto() {
  const formulario = document.getElementById('form-contacto');
  if (!formulario) return;

  formulario.addEventListener('submit', async evento => {
    evento.preventDefault();
    const datos = {
      nombre: document.getElementById('c-nombre').value,
      correo: document.getElementById('c-correo').value,
      telefono: document.getElementById('c-telefono').value,
      tipo: document.getElementById('c-tipo').value,
      mensaje: document.getElementById('c-mensaje').value
    };

    const errores = [];
    if (datos.nombre.trim() === '') errores.push('El nombre es obligatorio.');
    if (!CORREO_VALIDO.test(datos.correo.trim())) errores.push('Escribe un correo con formato válido, por ejemplo nombre@correo.com.');
    if (datos.telefono.trim() !== '' && !/^[0-9+\s()-]{7,20}$/.test(datos.telefono.trim())) errores.push('El teléfono solo puede contener números, espacios, +, - y paréntesis.');
    if (datos.tipo === '') errores.push('Elige un tipo de solicitud.');
    if (datos.mensaje.trim().length < 10) errores.push('El mensaje debe tener al menos 10 caracteres.');
    if (errores.length > 0) return mostrarMensaje('Revisa los datos del formulario:', 'error', errores, 'mensaje-contacto');

    const { ok, datos: respuesta } = await pedir('/contacto', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datos)
    });
    if (!ok) return mostrarMensaje(respuesta.error || 'No se pudo enviar el mensaje.', 'error', respuesta.detalles || [], 'mensaje-contacto');

    mostrarMensaje(respuesta.mensaje, 'exito', [], 'mensaje-contacto');
    formulario.reset();
  });
}

/* ---------------------------------------------------------------
   Arranque
---------------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', () => {
  iniciarNavegacion();
  iniciarMenu();
  mostrarDestacados();
  mostrarPromociones();
  iniciarAdministracion();
  iniciarAdministracionPromos();
  iniciarContacto();
});
