# Apellidos hispanos, homonimos y registros coloniales

## 1. Doble apellido y orden
- Registra siempre `paterno` y `materno` por separado en `raices person add`.
- En actas del siglo XIX e inicios del XX, un hijo puede figurar solo con el apellido paterno, solo con el materno (si es *hijo natural* o sin padre declarado), o con el apellido de crianza.
- Mujeres casadas aparecen con frecuencia como `ApellidoSoltera de ApellidoEsposo` o `Vda. de ...`. Busca siempre por apellido de soltera en bautismos de hijos y defunciones.
- En Brasil (lusofono), el orden historico suele invertir los apellidos (materno primero, paterno al final).

## 2. Variantes foneticas frecuentes en manuscritos
Guarda siempre las grafias encontradas en `--variant` sin normalizarlas a ciegas:
- `b` / `v` (Valdivia / Baldivia, Borda / Vorda)
- `s` / `z` / `c` (Salazar / Salasar, Mendoza / Mendosa, Caceres / Caseres)
- `y` / `i` (Ybanez / Ibanez, Arroyo / Arroio)
- `h` muda inicial o medial (Herrera / Errera, Hilario / Ilario)
- `j` / `g` / `x` colonial (Jimenez / Ximenez, Mejias / Mexias, Tejada / Texada)
- `ll` / `y` y diptongos quechua/aymara (`u`/`o`, `i`/`e`: Condori / Cunduri, Mamani / Mamane).

## 3. Homonimos masivos (Garcia, Lopez, Flores, Mendoza, Condori)
Un nombre igual **nunca** prueba identidad. Para unir dos registros de un apellido frecuente exige al menos **dos discriminadores independientes**:
- Conyuge o padres nombrados.
- Padrinos / testigos repetidos entre hermanos.
- Parroquia o anexo exacto + ventana de edad coherente.
- Registra siempre un control de rivales (`--control-summary`) en `raices edge add` verificando si existia otra pareja homonima coetanea en el mismo pueblo.

## 4. Libros separados y etiquetas de casta
- Antes del registro civil, muchas parroquias llevaron libros separados (*Espanoles*, *Indios*, *Castas/Pardos/Morenos*). Revisa todas las series del periodo.
- Las etiquetas estamentales (*espanol*, *indio*, *mestizo*, *pardo*, *vecino*, *hijo natural*, *exposito*) se registran **exclusivamente** como cita literal en `--caste-quote`, nunca como atributo biologico o racial de la persona.
