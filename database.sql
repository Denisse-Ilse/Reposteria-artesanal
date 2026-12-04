-- ============================================================
--  Dulce Horno · Repostería artesanal
--  Script completo de creación (base de datos nueva, con ampliaciones)
-- ============================================================

CREATE DATABASE IF NOT EXISTS reposteria
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE reposteria;

-- Productos del catálogo
CREATE TABLE IF NOT EXISTS productos (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    nombre      VARCHAR(120)  NOT NULL,
    descripcion VARCHAR(500)  NOT NULL,
    categoria   VARCHAR(60)   NOT NULL,
    precio      DECIMAL(10,2) NOT NULL,
    imagen      VARCHAR(255),
    disponible  BOOLEAN       NOT NULL DEFAULT TRUE,
    destacado   BOOLEAN       NOT NULL DEFAULT FALSE
);

-- Promociones administrables, con fechas de vigencia
CREATE TABLE IF NOT EXISTS promociones (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    titulo       VARCHAR(120) NOT NULL,
    descripcion  VARCHAR(300) NOT NULL,
    condiciones  VARCHAR(300),
    fecha_inicio DATE         NOT NULL,
    fecha_fin    DATE         NOT NULL,
    activa       BOOLEAN      NOT NULL DEFAULT TRUE
);

-- Solicitudes enviadas desde el formulario de contacto
CREATE TABLE IF NOT EXISTS contactos (
    id             INT AUTO_INCREMENT PRIMARY KEY,
    nombre         VARCHAR(120) NOT NULL,
    correo         VARCHAR(160) NOT NULL,
    telefono       VARCHAR(20),
    tipo           VARCHAR(20)  NOT NULL,
    mensaje        VARCHAR(1000) NOT NULL,
    fecha_registro TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Datos iniciales opcionales
INSERT INTO productos (nombre, descripcion, categoria, precio, imagen, disponible, destacado) VALUES
('Pastel de chocolate', 'Bizcocho húmedo con ganache de chocolate semiamargo.', 'Pasteles', 45.00, 'pastel.svg', TRUE, TRUE),
('Cupcake de vainilla', 'Cupcake esponjoso con betún de mantequilla y chispas de colores.', 'Cupcakes', 28.00, 'cupcake.svg', TRUE, TRUE),
('Galletas de avena y pasas', 'Docena de galletas horneadas al momento.', 'Galletas', 60.00, 'galleta.svg', TRUE, FALSE),
('Brownie con nuez', 'Brownie denso de chocolate con trozos de nuez tostada.', 'Brownies', 35.00, 'brownie.svg', TRUE, FALSE),
('Cheesecake de frutos rojos', 'Rebanada de cheesecake horneado con mermelada casera.', 'Cheesecake', 55.00, 'cheesecake.svg', TRUE, TRUE),
('Conchas tradicionales', 'Pan dulce recién horneado con cubierta de azúcar.', 'Pan dulce', 14.00, 'pandulce.svg', FALSE, FALSE);

INSERT INTO promociones (titulo, descripcion, condiciones, fecha_inicio, fecha_fin, activa) VALUES
('Docena de cupcakes con 15% de descuento', 'Elige hasta tres sabores para tu docena.', 'Pedido con 48 horas de anticipación. No acumulable.', CURDATE() - INTERVAL 5 DAY, CURDATE() + INTERVAL 30 DAY, TRUE),
('Lleva 6 conchas y paga 5', 'Válido en conchas tradicionales, de lunes a viernes.', 'Sujeto a disponibilidad del día.', CURDATE() - INTERVAL 1 DAY, CURDATE() + INTERVAL 14 DAY, TRUE),
('Promoción de temporada pasada', 'Esta promoción ya terminó y no se muestra en el sitio.', NULL, CURDATE() - INTERVAL 60 DAY, CURDATE() - INTERVAL 30 DAY, TRUE);
