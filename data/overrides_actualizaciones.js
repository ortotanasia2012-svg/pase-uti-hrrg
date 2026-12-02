/* ==========================================================================
   AntibioticApp Web — Parches / Actualizaciones Clínicas 2025–2026
   Se aplica sobre window.ABX_DATA sin modificar abxapp_data.js, de modo que
   sobrevive a futuras re-extracciones con ACTUALIZAR_DATOS.ps1.
   ========================================================================== */
(() => {
  const DATA = window.ABX_DATA;
  if (!DATA || !DATA.sections || !DATA.sections.tratamientos) return;

  const NOW = new Date('2026-03-15T12:00:00Z').getTime();

  const PATCHES = {
    // 1. NAC Ambulatorio <60 años sin comorbilidad
    'b717b978-df49-4768-8ad4-8475a772274e': {
      r: 'Actualizado: Guía NAC SADI 2025/2026 (Medicina Bs As Vol.86) · ATS 2025',
      u: NOW,
      prependCard: [
        'Actualización Guía NAC SADI 2025/2026 · ATS 2025',
        '- **Duración acortada:** **3 a 5 días** una vez alcanzada estabilidad clínica (en lugar de 5–7 días fijos).\n- **Elección:** Aminopenicilina VO a dosis altas (**Amoxicilina** 1 g c/8 h); alternativas Doxiciclina o macrólido según resistencia local.\n- **Diagnóstico:** Radiografía de tórax mandatoria; ATS 2025 incorpora ecografía pulmonar (LUS) por operadores entrenados.\n- **Virus respiratorios:** Jerarquizar Influenza/VSR/SARS-CoV-2. *Sin consenso ATS 2025 vs IDSA:* en ambulatorios sanos virus-positivos se sugiere diferir antibiótico.\n- **Corticoides:** NO indicados en NAC no grave.'
      ],
      replaceCard: {
        'Duración': '- **3 a 5 días** una vez alcanzada estabilidad clínica (SADI 2025/2026 · ATS 2025).'
      },
      appendSource: '\n- Abordaje de la neumonía adquirida en la comunidad en adultos — Comisión de Uso Adecuado de Recursos, SADI (Medicina Buenos Aires, Vol. 86 Nº 1, marzo 2026)'
    },

    // 2. NAC Ambulatorio >60 años o con comorbilidad
    '2ab1a696-27f2-4df5-8a74-5c4666b6bc80': {
      r: 'Actualizado: Guía NAC SADI 2025/2026 (Medicina Bs As Vol.86) · ATS 2025',
      u: NOW,
      prependCard: [
        'Actualización Guía NAC SADI 2025/2026 · ATS 2025',
        '- **Duración acortada:** **3 a 5 días** una vez lograda estabilidad clínica.\n- **Elección:** **Amoxicilina/Ácido Clavulánico** VO (dosis altas) o terapia combinada; alternativa en alergia grave: **Levofloxacina** 750 mg/día (precaución en ancianos/Parkinson por riesgo de delirium).\n- **Evaluación de gravedad:** Reafirma **CURB-65** y **PSI** para definir sitio de atención.\n- **Corticoides:** NO recomendados en NAC ambulatoria/no grave.'
      ],
      replaceCard: {
        'Duración': '- **3 a 5 días** una vez alcanzada estabilidad clínica (SADI 2025/2026 · ATS 2025).'
      },
      appendSource: '\n- Abordaje de la neumonía adquirida en la comunidad en adultos — SADI (Medicina Buenos Aires, marzo 2026)'
    },

    // 3. NAC Paciente internado en sala general
    '7006816a-db83-492e-a1e9-9eb4e7fbc069': {
      r: 'Actualizado: Guía NAC SADI 2025/2026 (Medicina Bs As Vol.86) · ATS 2025',
      u: NOW,
      prependCard: [
        'Actualización Guía NAC SADI 2025/2026 · ATS 2025',
        '- **Duración acortada:** **3 a 5 días** si alcanza estabilidad clínica (afebril 48–72 h, hemodinámicamente estable).\n- **Esquema:** Aminopenicilina/IBL (**Ampicilina/Sulbactam**) o **Ceftriaxona** EV; SADI 2025/2026 reserva la asociación sistemática con macrólidos principalmente para cuadros de mayor gravedad o sospecha de atípicos.\n- **Rotación precoz a VO** y uso de paneles moleculares/antígenos virales para desescalamiento.\n- **Corticoides:** NO indicados en NAC no grave.\n- *Sin consenso ATS 2025 vs IDSA:* manejo antibiótico empírico en internados no graves con panel viral positivo (IDSA no co-firmó ATS 2025 por riesgo de sobretratamiento).'
      ],
      replaceCard: {
        'Duración': '- **3 a 5 días** tras estabilidad clínica (SADI 2025/2026 · ATS 2025).'
      },
      appendSource: '\n- Abordaje de la neumonía adquirida en la comunidad en adultos — SADI (Medicina Buenos Aires, marzo 2026)'
    },

    // 4. NAC Paciente internado en UTI
    '2c5d34d1-e436-4efa-8271-c3aa3e700344': {
      r: 'Actualizado: Guía NAC SADI 2025/2026 (Medicina Bs As Vol.86) · ATS 2025',
      u: NOW,
      prependCard: [
        'Actualización Guía NAC SADI 2025/2026 · ATS 2025',
        '- **Duración:** **5 a 7 días** según evolución clínica y aislamiento microbiológico.\n- **Esquema combinado obligatorio:** Betalactámico EV (**Ceftriaxona** 2 g/día o **Ampicilina/Sulbactam** dosis altas) + **Macrólido** EV (**Azitromicina** / **Claritromicina**) o **Levofloxacina** EV.\n- **Corticoides sistémicos (Hidrocortisona):** Beneficio demostrado reduciendo mortalidad en **NAC grave bacteriana** y **COVID-19 grave-crítico** (asociado a bloqueadores IL-6 o baricitinib). **Evitar/cautela en neumonía grave por Influenza.**\n- **Patógenos MDR (*Pseudomonas* / SAMR):** Cubrir solo ante colonización/infección previa o enfermedad pulmonar estructural grave; desescalar a las 48–72 h.'
      ],
      replaceCard: {
        'Duración': '- **5 a 7 días** en UTI según respuesta clínica y microbiología (SADI 2025/2026 · ATS 2025).'
      },
      appendSource: '\n- Abordaje de la neumonía adquirida en la comunidad en adultos — SADI (Medicina Buenos Aires, marzo 2026)'
    },

    // 5. NAC Riesgo Pseudomonas
    'ba612e54-bec1-4b41-9961-b7f9519e1e90': {
      r: 'Actualizado: Guía NAC SADI 2025/2026 · IDSA AMR',
      u: NOW,
      prependCard: [
        'Actualización Guía NAC SADI 2025/2026',
        '- Restringir cobertura empírica anti-*Pseudomonas* (**Piperacilina/Tazobactam**, **Cefepime** o **Meropenem** en infusión extendida) a pacientes con **colonización/infección previa** o **enfermedad pulmonar estructural grave** (bronquiectasias).\n- Desescalar obligatoriamente a las 48–72 h si los cultivos respiratorios/hemocultivos resultan negativos.'
      ],
      appendSource: '\n- Abordaje de la neumonía adquirida en la comunidad en adultos — SADI (Medicina Buenos Aires, marzo 2026)'
    },

    // 6. NAC Riesgo SAMR
    '5716989a-730f-4258-9f34-a2ed38b91329': {
      r: 'Actualizado: Guía NAC SADI 2025/2026',
      u: NOW,
      prependCard: [
        'Actualización Guía NAC SADI 2025/2026',
        '- Reservar cobertura empírica anti-SAMR (**Vancomicina** guiada por AUC/MIC o **Linezolid**) para antecedente de infección/colonización previa por SAMR, neumonía necrotizante/cavitada o coinfección post-Influenza grave.\n- Si el hisopado nasal PCR/cultivo y muestras respiratorias son negativos a las 48 h, suspender cobertura anti-SAMR.'
      ],
      appendSource: '\n- Abordaje de la neumonía adquirida en la comunidad en adultos — SADI (Medicina Buenos Aires, marzo 2026)'
    },

    // 7. Pielonefritis mujeres (IDSA cUTI 2025)
    'd49331f8-0900-4282-8d52-e41c9a9cd6d3': {
      r: 'Actualizado: Guía IDSA cUTI 2025 · SADI',
      u: NOW,
      prependCard: [
        'Actualización Guía IDSA cUTI 2025',
        '- **Duración acortada:** **5–7 días** (fluoroquinolona) ó **7 días** (no-fluoroquinolona efectiva, **incluso con bacteriemia Gram negativa estable**), en lugar de 10–14 días.\n- **Evaluación en 4 pasos:** 1) Sepsis vs sin sepsis, 2) Riesgo de resistencia/ATB últimos 90 días, 3) Seguridad/ClCr, 4) Antibiograma local.\n- **Rotación precoz EV→VO** al lograr mejoría clínica y sensibilidad en urocultivo. Evitar **Ciprofloxacina** empírica si resistencia local de *E. coli* >10%.'
      ],
      replaceCard: {
        'Duración': '- **7 días** con betalactámicos/no-quinolonas (incluso con bacteriemia G- estable) ó **5–7 días** con fluoroquinolona si buena respuesta clínica (IDSA cUTI 2025).'
      },
      appendSource: '\n- IDSA Clinical Practice Guideline for Complicated Urinary Tract Infections (cUTI), 2025'
    }
  };

  for (const item of DATA.sections.tratamientos) {
    const patch = PATCHES[item.id];
    if (!patch) continue;
    if (patch.r) item.r = patch.r;
    if (patch.u) item.u = patch.u;
    if (patch.replaceCard) {
      for (const card of item.c) {
        if (patch.replaceCard[card[0]]) card[1] = patch.replaceCard[card[0]];
      }
    }
    if (patch.prependCard) {
      item.c.unshift(patch.prependCard);
    }
    if (patch.appendSource) {
      item.s = (item.s || '') + patch.appendSource;
    }
  }
})();
