# Turf Piepoli 0.4.0

Turf Piepoli reúne calendarios, programas, resultados y estadísticas del turf argentino. Consulta las fuentes públicas de Palermo, San Isidro, La Plata y circuitos regionales directamente desde cada dispositivo. Podés seguir favoritos, comparar participantes y abrir repeticiones oficiales en YouTube.

## Descarga e instalación

Elegí el archivo que corresponda a tu dispositivo en la tabla de descargas de la publicación. [Ver Turf Piepoli 0.4.0](https://github.com/galopiepoli/Turf_Piepoli/releases/tag/v0.4.0)

| Plataforma | Archivo |
| --- | --- |
| Android 7 o posterior, ARM64 o x86-64 | `Turf-Piepoli-Android.apk` |
| Windows de 64 bits (x64) | `Turf-Piepoli-Windows-x64.exe` |
| Mac Intel, destino macOS Monterey 12 | `Turf-Piepoli-macOS-Intel.zip` |
| Mac con Apple Silicon (ARM64) | `Turf-Piepoli-macOS-arm64.zip` |
| Código fuente y documentación | `Turf-Piepoli-Codigo-Fuente.zip` |

- **Android.** Abrí el APK descargado y seguí el asistente de instalación. Android puede solicitar autorización para instalar desde la app que abrió el archivo. Después abrí **Turf Piepoli**.
- **Windows.** Ejecutá el EXE. La interfaz se abre como archivo local en tu navegador predeterminado. Dejá activo el ejecutable para que sigan las actualizaciones.
- **macOS.** Si tenés dudas sobre tu arquitectura, revisá ** → Acerca de esta Mac**. Elegí el ZIP de Intel o Apple Silicon, descomprimilo y abrí **Turf Piepoli.app**. La interfaz se abre en tu navegador y el proceso de Turf Piepoli sigue activo en segundo plano. Los paquetes de Mac se entregan sin notarización de Apple.

## Cómo funciona

Al abrirse, la app consulta los hipódromos por Internet y guarda los datos en una base SQLite local. Mientras está activa, vuelve a intentar la sincronización 45 minutos después de cada ciclo. Si se interrumpe la conexión, conserva los últimos datos descargados. Cada dispositivo mantiene su propio historial y preferencias.

**Fuentes** muestra el último intento y el estado de cada hipódromo. La cobertura depende de lo que publique cada uno. El Stud Book Argentino incorpora datos regionales y complementa La Plata. En la misma sección se pueden abrir documentos oficiales de Mendoza y La Punta. Los resultados provisionales de La Plata se excluyen de las estadísticas de efectividad. Los nombres se identifican por fuente y un mismo participante puede tener fichas separadas entre hipódromos.

## Tutorial de uso

1. **Empezá por Carreras.** En la primera apertura, mantené la app activa y conectada a Internet. Entrá en **Fuentes** para ver cómo avanza la sincronización. Después filtrá **Carreras** por fecha, hipódromo, distancia o estado. Abrí una carrera para consultar sus participantes, el resultado y la fuente.
2. **Compará participantes.** Entrá en **Comparador**, elegí caballos, jockeys o entrenadores y agregá fichas por nombre. Aplicá los mismos filtros de pista, distancia, fechas y superficie a toda la selección. Mirá la cantidad de clasificaciones que respalda cada porcentaje. Si dos caballos tienen posición oficial en una misma carrera, aparece en **Cruces directos**. Podés exportar la comparación en CSV.
3. **Seguí favoritos y guardá notas.** Desde **Fichas**, marcá un participante como favorito. En **Herramientas → Radar de favoritos**, revisá próximas participaciones y resultados. Para anotar algo sobre una carrera, abrí su detalle y usá **Mi nota → Guardar nota**. Después buscala en **Cuaderno de carreras**.
4. **Buscá marcas y estadísticas.** En **Herramientas**, usá **Tabla de tiempos** para ordenar marcas de un mismo hipódromo, superficie y distancia. **Estadísticas por padre** reúne descendientes y resultados disponibles. **Clasificación por condiciones** permite elegir filtros, una métrica y el tamaño mínimo de muestra.
5. **Mirá una repetición.** Entrá en **Repeticiones**, buscá por hipódromo, fecha, carrera o caballo y elegí **Abrir en YouTube**. Si la ficha oficial no trae video individual, la carrera ofrece **Buscar en YouTube** con sus datos.
6. **Leé las tabuladas.** Entrá en **Tabuladas**, escribí el nombre de un caballo y seleccioná su campaña. Aplicá filtros, revisá el tamaño de la muestra y exportá el CSV. También podés llegar desde el participante de una carrera, una ficha o el comparador. Abrí **Performance detallada** cuando aparezca el enlace al Stud Book.
7. **Explorá las dos herramientas nuevas.** En **Duplas de jockey y entrenador**, elegí una muestra mínima y filtrá por condiciones. En **Rendimiento entre carreras**, compará grupos según los días desde la clasificación anterior registrada.
8. **Personalizá la app.** Abrí **Personalización** para elegir uno de los diez temas o crear el tuyo. Podés cambiar los colores de navegación, fondo, tarjetas y acentos, ver una muestra y guardar la paleta para usarla de nuevo.

Podés exportar los datos disponibles en CSV o JSON desde **Fuentes**. En esta versión se verificaron la lógica de la app con datos reales, la firma del APK y las arquitecturas de los binarios. Queda pendiente validar la instalación en equipos nativos de las plataformas de destino, incluida una Mac Intel con Monterey.
