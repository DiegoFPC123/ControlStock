# InventarioPro - Sistema de Gestión de Inventario

Aplicación web/móvil moderna y minimalista para la gestión de inventario de microempresas. Diseñada con enfoque en simplicidad y facilidad de uso.

## 📁 Estructura del Proyecto

```
inventariopro/
├── frontend/                    # Interfaz de usuario
│   ├── index.html              # Punto de entrada HTML
│   ├── styles.css              # Estilos CSS modernos
│   ├── js/
│   │   └── app.js              # Lógica del frontend
│   └── package.json            # Configuración del frontend
│
├── backend/                     # Lógica y gestión de datos
│   ├── index.js                # Punto de entrada del backend
│   ├── package.json            # Configuración del backend
│   ├── src/
│   │   └── product-service.js  # Servicio de productos
│   └── data/
│       └── products.json       # Datos de ejemplo
│
└── README.md                   # Documentación
```

## 🎯 Características Principales

- **Arquitectura Separada**: Frontend y backend claramente separados
- **Diseño Moderno y Minimalista**: Interfaz limpia y profesional
- **Totalmente Funcional**: Funciona completamente en el navegador
- **Escalable**: Estructura preparada para integración con base de datos real
- **Responsiva**: Funciona en computadoras, tablets y móviles

## 🚀 Cómo Usar

### Instalación
1. Clona o descarga este repositorio
2. Abre el archivo `frontend/index.html` en tu navegador web
3. ¡Listo! La aplicación está disponible offline

### Inicio de Sesión
- Ingresa cualquier correo y contraseña (ej: `test@test.com` / `123456`)
- Se creará una sesión simulada

## 📱 Pantallas Incluidas

### 1. Pantalla de Inicio de Sesión
- Formulario simple con campos de correo/usuario y contraseña
- Autenticación simulada (acepta cualquier credencial)
- Diseño moderno con gradientes y animaciones

### 2. Dashboard Principal
- Resumen general del inventario:
  - Total de productos
  - Productos con stock bajo
  - Productos agregados recientemente
- Lista de productos recientes
- Alertas de stock bajo visibles

### 3. Vista General del Inventario
- Tabla organizada con todos los productos
- Búsqueda en tiempo real por nombre, categoría o descripción
- Indicadores visuales de estado del stock (colores)
- Botones para editar y eliminar productos

### 4. Formulario de Productos
- Campos completos: nombre, categoría, precio, cantidad, stock mínimo, descripción
- Validación de datos
- Modo de creación y edición
- Almacenamiento inmediato en localStorage

### 5. Sistema de Alertas
- Indicadores visuales de stock bajo (amarillo) y sin stock (rojo)
- Mensajes claros: "Stock bajo", "Quedan pocas unidades", "Sin stock"
- Secciones destacadas en el dashboard

## 💾 Almacenamiento

Los datos se guardan automáticamente en el **localStorage** de tu navegador:
- **Clave**: `inventario_pro_products`
- **Clave de sesión**: `inventario_pro_user`

## 🎨 Paleta de Colores

- **Primario**: Azul (#3B82F6)
- **Éxito**: Verde (#10B981)
- **Advertencia**: Amarillo (#F59E0B)
- **Peligro**: Rojo (#EF4444)

## 🛠️ Tecnologías Utilizadas

- **HTML5** - Estructura semántica
- **CSS3** - Estilos modernos con variables CSS
- **JavaScript (ES6+)** - Lógica de aplicación
- **Font Awesome** - Iconos
- **Google Fonts (Inter)** - Tipografía

## 🔄 Futuras Integraciones

Esta estructura está preparada para:
- Integración con Node.js/Express
- Conexión a MongoDB, PostgreSQL o MySQL
- API REST completa
- Autenticación JWT
- Documentación con Swagger

---

**Desarrollado con ❤️ para microempresas**