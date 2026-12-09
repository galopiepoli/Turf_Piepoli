# Turf Piepoli 0.4.0

Cada instalación obtiene los datos oficiales por Internet y conserva su propio historial en SQLite. No hace falta instalar ni configurar un servidor, conectar el teléfono a una computadora, ni importar archivos. La app intenta sincronizar al abrirse y 45 minutos después de terminar cada ciclo mientras está activa. Si se interrumpe Internet, muestra los últimos registros guardados.

## Primeros pasos

Descargá tu versión de Turf Piepoli para Android, Windows o Mac desde la publicación. [Turf Piepoli 0.4.0](https://github.com/galopiepoli/Turf_Piepoli/releases/tag/v0.4.0)

El [tutorial escrito](docs/TUTORIAL.md) explica la instalación y cómo usar las carreras, el comparador, las repeticiones y las herramientas.

## Arranque

- **Windows x64**. Abrí el EXE. La interfaz se abre como archivo local en el navegador predeterminado. Mantené abierta la ventana del ejecutable para que sigan las actualizaciones.
- **Mac Intel (Monterey 12) o Apple Silicon**. Elegí el ZIP de tu arquitectura, descomprimilo y abrí `Turf Piepoli.app`. La interfaz se abre como archivo local en el navegador predeterminado. La app sigue activa en segundo plano. Podés cerrarla desde Monitor de Actividad buscando `turf-piepoli`. Los paquetes no tienen firma con Developer ID ni notarización. El destino declarado del paquete es macOS 12.0 y el ejecutable declara 11.0 como mínimo.
- **Android 7 o posterior de 64 bits**. Instalá el APK y abrí Turf Piepoli. La interfaz, el extractor y SQLite están incluidos. Funciona con Wi-Fi o datos móviles. La app muestra el historial guardado aunque en ese momento no tenga Internet.

En escritorio los datos quedan en `Turf Piepoli/turf.sqlite` dentro del directorio de configuración del usuario (Application Support en macOS y AppData/Roaming en Windows). Cerrá la app antes de copiar la base para respaldo. En Android, SQLite se guarda en el espacio privado de la aplicación.

## Fuentes comprobadas

| Fuente | Acceso | Cobertura implementada |
| --- | --- | --- |
| [San Isidro](https://hipodromosanisidro.com/programacion/calendario/hoy) | HTML público con JSON incrustado en el programa, sin API pública confirmada | Descubre próximos programas y reuniones cercanas publicadas. Lee carreras, participantes, resultados, pesos, tiempo oficial, reparto de premios, pedigrí de primera generación y otros campos cuando aparecen. |
| [Palermo](https://old.palermo.com.ar/es/turf/calendario-de-carreras) | HTML público enlazado desde el calendario | Próximas fechas del calendario y hasta cuatro reuniones recientes con enlaces, con clasificaciones y participantes cuando están publicados. Un día sin detalle permanece como reunión. |
| [La Plata](https://www.hipodromolaplata.gba.gov.ar/h/index.php) | Programas web públicos y PDF enlazado de resultados | Programas y posiciones verificadas al cruzar fecha, carrera, distancia, mandil y nombre. Si el PDF dice «Sin Actualizar», se muestran como resultados publicados pendientes y se excluyen del cálculo de efectividad. Un PDF con formato no reconocido queda enlazado y se conserva el programa o la última clasificación válida. |
| [Stud Book Argentino](https://www.studbook.org.ar/reuniones) | Calendario y detalle público de reuniones | Programas y resultados regionales publicados en el mes actual y anterior dentro de la ventana de sincronización. Complementa La Plata con la identificación y las actuaciones publicadas. Cuando hay programa local, se cotejan fecha, número, nombre, distancia y caballos antes de incorporar la clasificación. |
| [Hipódromo La Punta](https://hipodromolapunta.com.ar/index.php?module=resultados&action=resultados_lista) | Índice oficial de resultados | Fecha de reunión y enlace a cada PDF disponible. |
| [Hipódromo de Mendoza](https://hipodromodemendoza.com.ar/carta-de-inscripcion/) | Cartas de inscripción del sitio oficial | Localiza los cinco avisos recientes y enlaza sus documentos oficiales. La fecha de la carta corresponde a la publicación. |

Se consultan páginas y documentos públicos, con pausas en los recorridos por carrera. Estos conectores dependen del formato publicado por cada hipódromo. La interfaz indica fallos y no rellena campos faltantes. La disponibilidad pública de una página no constituye una licencia de redistribución. Revisar las condiciones de cada fuente antes de cualquier publicación externa o explotación comercial de datos.

## Novedades de la versión 0.4

- **Tabuladas.** Buscador de campañas con filtros por fecha, pista, distancia, hipódromo y estado. Los registros muestran posiciones, pesos, márgenes, dividendos, tiempos de carrera, referencias y otros campos disponibles. Se pueden ordenar y exportar a CSV. Hay accesos desde las fichas, el comparador y los participantes de cada carrera.
- **Historial e identidad.** Cuando se dispone del identificador exacto del Stud Book, las actuaciones con ese identificador aparecen en la misma campaña. Las demás fichas mantienen la identidad de su fuente. La tabla reúne todos los registros disponibles en la base local. Cuando el Stud Book ofrece la performance detallada del mismo ejemplar, se puede consultar desde la campaña.
- **Duplas de jockey y entrenador.** Compará participaciones por hipódromo y condiciones con una muestra mínima configurable.
- **Rendimiento entre carreras.** Agrupa las clasificaciones según los días desde la clasificación anterior registrada. El historial de cada archivo es acumulativo y el intervalo puede contener actuaciones que aún no se incorporaron.
- **Identidad visual.** Logo basado en la imagen suministrada, en la interfaz, el APK, el ejecutable de Windows y ambas apps de macOS.

## Funciones de la versión 0.3

- **Personalización**. Diez temas incluidos y un editor para crear, editar y eliminar paletas. Permite elegir color principal, navegación, fondo y tarjetas, y ajustar la densidad de las tablas.
- **Comparador**. Caballos, jockeys y entrenadores tienen selecciones independientes. Se pueden aplicar filtros comunes de hipódromo, superficie, distancia y fechas, ver puestos recientes, puesto medio, victorias, efectividad y cruces directos entre caballos, y exportar el resultado en CSV. Los cruces cuentan carreras en las que ambos tienen posición oficial. El puesto medio toma todas las clasificaciones filtradas y cada ficha muestra su muestra disponible.
- **Repeticiones**. Palermo y San Isidro vinculan carreras con videos de YouTube en sus páginas oficiales. La biblioteca reúne esos enlaces. La tarjeta de la carrera abre YouTube desde el navegador o la app disponible. Si el programa no publica un video individual, el detalle ofrece una búsqueda por hipódromo, fecha, número y nombre de carrera. La Plata publica enlaces generales de transmisión en las páginas consultadas.
- **Radar de favoritos**. Próximas participaciones y resultados de los caballos, jockeys y entrenadores marcados.
- **Tabla de tiempos**. Ordena marcas oficiales en grupos del mismo hipódromo, superficie y distancia. La condición publicada se muestra junto al tiempo cuando está disponible.
- **Estadísticas por padre**. Consulta los linajes disponibles y los resultados de cada ficha descendiente.
- **Clasificación por condiciones**. Permite filtrar por pista, distancia, hipódromo y fechas, ordenar por distintas métricas y fijar una muestra mínima.
- **Cuaderno de carreras**. Las observaciones se guardan desde el detalle de cada carrera y se pueden buscar por texto.

Las selecciones, temas personalizados, favoritos y notas se guardan en el perfil local del navegador en escritorio y en el almacenamiento de la app en Android. En escritorio, usar la misma carpeta de datos y el mismo perfil del navegador permite conservar los datos al actualizar. En Android, actualizá sobre la instalación existente para conservarlos. Cada dispositivo acumula su propio historial. Los resultados provisionales de La Plata se muestran cuando coinciden con el programa y se excluyen de la efectividad. La efectividad divide victorias por clasificaciones numéricas en resultados oficiales. La identificación de participantes se mantiene por fuente.

## Compilación

Go 1.24 y SQLite sin dependencia de C. Desde el código fuente, `./build-desktop.sh /ruta/de/salida all` produce binarios Linux y Windows y paquetes macOS Intel y ARM. El código del APK está en `android/`. `build-android.sh` recibe la carpeta de salida, el archivo `android.jar`, la carpeta de Android Build Tools, el JAR de ECJ, un almacén de claves con alias `turf` y la carpeta `bin` del compilador LLVM de Android NDK r27c. Incluye JNI para arm64-v8a y x86_64. Lee la contraseña de `TP_RELEASE_KEY_PASSWORD`.

El APK entregado tiene firma de instalación local y se verificó con apksigner. Los binarios de escritorio se compilaron en Linux. La ejecución nativa en Android, Windows y macOS requiere una prueba en esos sistemas.

El recurso de Windows se puede regenerar con `rsrc -arch amd64 -ico packaging/TurfPiepoli.ico -o icon_windows_amd64.syso`. Los paquetes de macOS usan el archivo `packaging/TurfPiepoli.icns` y Android usa los recursos de `android/res`.
