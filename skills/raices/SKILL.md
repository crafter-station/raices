---
name: raices
description: "Investiga y audita un arbol genealogico con rigor documental usando la CLI `raices` (hecha para apellidos y archivos de LATAM). Usalo cuando alguien quiera empezar su arbol familiar, entrevistar parientes, consultar cobertura de archivos, registrar partidas, auditar eslabones debiles o exportar un arbol redactando personas vivas."
allowed-tools: Bash(raices:*), Bash(npx @crafter/raices:*)
---

# raices

Tu arbol genealogico en disco con rigor documental. Cada dato exige fuente, cada arista `hijo -> padre` tiene un grado calculado (`G0` a `G4`) y las personas vivas se redactan por defecto al exportar.

Instalacion: `npm i -g @crafter/raices` (o directo con `npx @crafter/raices`)

## Empieza aqui

Este archivo es un **stub evergreen de descubrimiento**, no la guia completa. Antes de ejecutar cualquier comando de `raices`, carga el flujo vigente directamente desde la CLI instalada:

```bash
raices skills get core             # empieza aqui: entrevista, ciclo de ahorro de tokens y reglas G0-G4
raices skills get core --full      # incluye referencias completas (entrevista, reglas epistemicas, apellidos)
```

La CLI sirve contenido que siempre coincide con la version instalada, asi las instrucciones nunca quedan desactualizadas entre releases.

## Skills especializadas embebidas

Carga una skill especializada segun el pais o la fase de investigacion:

```bash
raices skills get peru             # guia probada de Peru (El Peruano, FamilySearch, AGN, AAL, plantillas)
raices skills get latam            # guias experimentales (Argentina, Mexico, Colombia, Chile)
raices skills get core --ref interview          # solo guia de entrevista familiar
raices skills get core --ref epistemic-rules    # solo matriz G0-G4 y lectura ciega
raices skills get core --ref apellidos-hispanos # solo doble apellido, variantes y castas
```

Ejecuta `raices skills list` para ver todas las skills disponibles en tu version instalada, o `raices schema` para el contrato JSON versionado de los comandos.
