const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

describe('FASE 1 — INTEGRIDAD DE CONTENIDOS Y CONCILIACIÓN DE SEMILLAS (ÉPICA E-005)', () => {
  let masterSeed;
  let duocModulesData;
  let institutionalModules;

  before(async () => {
    // 1. Cargar archivo maestro consolidado
    const seedPath = path.join(__dirname, '../data/helpCenterMasterSeed.json');
    assert.ok(fs.existsSync(seedPath), 'El archivo helpCenterMasterSeed.json debe existir');
    masterSeed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));

    // 2. Cargar Fuente A (duocModulesData.js)
    duocModulesData = await import('../../frontend/src/data/duocModulesData.js');

    // 3. Cargar Fuente B (institutionalModules.json)
    const bPath = path.join(__dirname, '../data/institutionalModules.json');
    institutionalModules = JSON.parse(fs.readFileSync(bPath, 'utf8'));
  });

  it('1. Conserva las 9 categorías originales de Fuente A y Fuente B', () => {
    const originalCategories = duocModulesData.DUOC_CATEGORIES;
    assert.equal(originalCategories.length, 9, 'Fuente A debe tener exactamente 9 categorías');

    const seedCategories = new Set(masterSeed.map((p) => p.categoryKey));
    originalCategories.forEach((cat) => {
      assert.ok(
        seedCategories.has(cat.id),
        `La categoría original '${cat.id}' (${cat.title}) debe existir en la semilla maestra`
      );
    });
  });

  it('2. Conserva los 45 submódulos originales de Fuente A con correspondencia 1:1', () => {
    const originalSubmodules = [];
    duocModulesData.DUOC_CATEGORIES.forEach((cat) => {
      (cat.submodules || []).forEach((sub) => {
        originalSubmodules.push({ id: sub.id.toLowerCase().trim(), title: sub.title, catId: cat.id });
      });
    });
    assert.equal(originalSubmodules.length, 45, 'Fuente A debe contener 45 submódulos');

    const seedProcMap = new Map(masterSeed.map((p) => [p.procedureId, p]));
    originalSubmodules.forEach((sub) => {
      const found = seedProcMap.get(sub.id);
      assert.ok(found, `Submódulo original '${sub.id}' debe existir en la semilla`);
      assert.equal(found.categoryKey, sub.catId, `Categoría de '${sub.id}' debe coincidir`);
      assert.equal(found.title, sub.title, `Título de '${sub.id}' debe coincidir exactamente`);
    });
  });

  it('3. Conserva el 100% de los 131 artículos originales con su HTML íntegro', () => {
    let originalArticleCount = 0;
    const originalArticlesMap = new Map();

    duocModulesData.DUOC_CATEGORIES.forEach((cat) => {
      (cat.submodules || []).forEach((sub) => {
        (sub.articles || []).forEach((art) => {
          originalArticleCount++;
          originalArticlesMap.set(String(art.id).trim(), {
            title: String(art.title).trim(),
            subId: sub.id.toLowerCase().trim(),
            body: art.body || '',
            summary: art.summary || '',
          });
        });
      });
    });
    assert.equal(originalArticleCount, 131, 'Fuente A debe contener exactamente 131 artículos');

    let seedArticleCount = 0;
    masterSeed.forEach((p) => {
      (p.articles || []).forEach((art) => {
        seedArticleCount++;
        const original = originalArticlesMap.get(String(art.id).trim());
        assert.ok(original, `El artículo '${art.id}' (${art.title}) debe ser originario de Fuente A`);
        assert.equal(art.title, original.title, `Título del artículo '${art.id}' debe ser idéntico`);
        assert.equal(art.body, original.body, `Cuerpo HTML del artículo '${art.id}' debe preservarse íntegramente`);
        assert.equal(art.summary, original.summary, `Resumen del artículo '${art.id}' debe ser idéntico`);
      });
    });

    assert.equal(seedArticleCount, 131, 'La semilla maestra debe contener exactamente 131 artículos (cero pérdidas)');
  });

  it('4. Recupera los 179 enlaces externos con URLs válidas (cero URLs vacías)', () => {
    let totalLinks = 0;
    let emptyUrls = 0;

    masterSeed.forEach((p) => {
      (p.articles || []).forEach((art) => {
        if (Array.isArray(art.externalLinks)) {
          art.externalLinks.forEach((link) => {
            totalLinks++;
            if (!link.url || typeof link.url !== 'string' || link.url.trim() === '') {
              emptyUrls++;
            }
          });
        }
      });
    });

    assert.equal(totalLinks, 179, 'Deben haberse recuperado exactamente 179 enlaces externos');
    assert.equal(emptyUrls, 0, 'No debe existir NINGÚN enlace con URL vacía');
  });

  it('5. Conserva las instrucciones originales en los 45 procedimientos con pasos estructurados', () => {
    const original45Subs = [];
    duocModulesData.DUOC_CATEGORIES.forEach((cat) => {
      (cat.submodules || []).forEach((sub) => {
        original45Subs.push(sub);
      });
    });

    const seedMap = new Map(masterSeed.map((p) => [p.procedureId, p]));

    original45Subs.forEach((orig) => {
      const proc = seedMap.get(orig.id.toLowerCase().trim());
      assert.ok(proc, `Procedimiento '${orig.id}' debe existir en semilla`);
      assert.ok(Array.isArray(proc.steps), `Pasos de '${orig.id}' deben ser un arreglo`);
      assert.ok(proc.steps.length > 0, `Procedimiento '${orig.id}' no debe tener pasos vacíos`);

      // Verificar que el texto original se conservó en rawInstructions
      assert.ok(proc.rawInstructions, `Procedimiento '${orig.id}' debe conservar rawInstructions`);
      assert.equal(proc.rawInstructions.trim(), orig.instructions.trim(), `rawInstructions debe ser idéntico al original en '${orig.id}'`);

      // Verificar que los pasos tienen números secuenciales
      proc.steps.forEach((step, idx) => {
        assert.equal(step.stepNumber, idx + 1, `stepNumber en '${orig.id}' paso ${idx} debe ser secuencial`);
        assert.ok(step.instruction && step.instruction.length > 0, `Instrucción del paso ${idx + 1} en '${orig.id}' no puede estar vacía`);
      });
    });
  });

  it('6. Verifica compatibilidad y destinos válidos para los 9 accesos rápidos (INTENT_SHORTCUTS)', () => {
    const shortcuts = duocModulesData.INTENT_SHORTCUTS;
    assert.equal(shortcuts.length, 9, 'Deben existir 9 accesos rápidos');

    const seedMap = new Map(masterSeed.map((p) => [p.procedureId, p]));

    shortcuts.forEach((sc) => {
      const targetProc = seedMap.get(sc.submoduleId);
      assert.ok(
        targetProc,
        `El destino '${sc.submoduleId}' del acceso rápido '${sc.id}' debe existir en la semilla maestra`
      );
      assert.equal(
        targetProc.categoryKey,
        sc.categoryId,
        `La categoría de '${sc.submoduleId}' debe coincidir con la esperada por el acceso rápido`
      );
    });
  });

  it('7. Verifica compatibilidad y artículos existentes para los 3 artículos destacados (PROMOTED_ARTICLES)', () => {
    const promoted = duocModulesData.PROMOTED_ARTICLES;
    assert.equal(promoted.length, 3, 'Deben existir 3 artículos destacados');

    const seedArticlesMap = new Map();
    masterSeed.forEach((p) => {
      (p.articles || []).forEach((a) => seedArticlesMap.set(String(a.id).trim(), { article: a, proc: p }));
    });

    promoted.forEach((pr) => {
      const artIdStr = String(pr.id).trim();
      const match = seedArticlesMap.get(artIdStr);
      assert.ok(
        match,
        `El artículo destacado '${pr.id}' (${pr.title}) debe existir dentro de la semilla consolidada`
      );
      assert.equal(
        match.proc.procedureId,
        pr.submoduleId,
        `El artículo destacado '${pr.id}' debe pertenecer al submódulo '${pr.submoduleId}'`
      );
      assert.equal(
        match.proc.categoryKey,
        pr.categoryId,
        `La categoría del submódulo debe coincidir con la del artículo destacado`
      );
    });
  });

  it('8. No inventa contenidos: requisitos, documentos y revisores ficticios eliminados de la migración', () => {
    masterSeed.forEach((p) => {
      assert.deepEqual(p.requirements, [], `Procedimiento '${p.procedureId}' no debe tener requisitos inventados`);
      assert.deepEqual(p.documents, [], `Procedimiento '${p.procedureId}' no debe tener documentos inventados`);
      assert.equal(p.lastReviewedBy, null, `Procedimiento '${p.procedureId}' no debe tener revisor ficticio`);
      assert.equal(p.lastReviewedAt, null, `Procedimiento '${p.procedureId}' no debe tener fecha de revisión ficticia`);
      assert.ok(p.importedAt, `Procedimiento '${p.procedureId}' debe tener fecha de importación explícita`);
    });
  });

  it('9. Simulación de Enriquecimiento No Destructivo sobre una base previamente sembrada', async () => {
    const { enrichExistingHelpProcedures } = await import('../scripts/migrateHelpContent.js');

    // Crear mock in-memory simulando base con los 47 registros antiguos
    const mockDb = new Map();
    institutionalModules.forEach((cat) => {
      (cat.submodules || []).forEach((sub) => {
        const id = String(sub.id).toLowerCase().trim();
        mockDb.set(id, {
          procedureId: id,
          categoryKey: cat.categoryKey,
          categoryTitle: cat.categoryTitle,
          title: sub.title,
          description: sub.description,
          status: id === 'seguro-medico' ? 'archived' : id === 'reintegros' ? 'draft' : 'published',
          requirements: id === 'asistencias-inasistencias' ? ['Requisito personalizado por admin humano'] : [],
          documents: [],
          steps: [{ stepNumber: 1, title: 'Ingreso al portal', instruction: 'Paso genérico antiguo' }],
          articles: [], // No tenía artículos
          version: id === 'asistencias-inasistencias' ? 2 : 1,
          versionHistory: id === 'asistencias-inasistencias' ? [{ version: 1, title: 'Versión previa' }] : [],
          lastReviewedAt: id === 'asistencias-inasistencias' ? new Date('2026-05-01') : null,
          lastReviewedBy: id === 'asistencias-inasistencias' ? { email: 'coordinador.humano@duoc.cl' } : null,
          publishedAt: new Date('2026-01-01'),
        });
      });
    });

    assert.equal(mockDb.size, 47, 'Base inicial debe tener los 47 registros antiguos de Fuente B');

    // Mock del modelo HelpProcedure
    const mockModel = {
      findOne: async ({ procedureId }) => {
        const doc = mockDb.get(procedureId);
        return doc ? { ...doc } : null;
      },
      create: async (doc) => {
        mockDb.set(doc.procedureId, { ...doc });
        return doc;
      },
      updateOne: async ({ procedureId }, { $set }) => {
        const existing = mockDb.get(procedureId);
        if (existing) {
          Object.assign(existing, $set);
        }
      },
    };

    // Ejecutar enriquecimiento
    const audit = await enrichExistingHelpProcedures({ HelpProcedure: mockModel }, masterSeed);

    assert.equal(mockDb.size, 77, 'Tras enriquecimiento, el total de trámites debe ser 77');
    assert.equal(audit.created, 30, 'Deben crearse 30 trámites nuevos provenientes exclusivamente de A');
    assert.equal(audit.articlesAdded, 43, 'Deben incorporarse 43 artículos en los 15 trámites preexistentes');

    let totalArticlesInDb = 0;
    mockDb.forEach((p) => {
      totalArticlesInDb += (p.articles || []).length;
    });
    assert.equal(totalArticlesInDb, 131, 'La base enriquecida debe contener los 131 artículos en total');

    // A. Comprobar que los 43 artículos de los 15 compartidos se incorporaron
    const shared15 = ['admision-regular', 'semestre-cero', 'tne-primera-vez', 'seguro-medico', 'programa-movilidad', 'especializaciones-informatica', 'calendario-academico-2026', 'inscripcion-asignaturas', 'asistencias-inasistencias', 'creditos-becas', 'notas-examenes', 'fondos-concursables-2026', 'duoc-laboral', 'suspension-academica', 'certificados-titulados'];
    let sharedArticlesFound = 0;
    shared15.forEach((id) => {
      const doc = mockDb.get(id);
      assert.ok(doc, `Procedimiento compartido '${id}' debe existir`);
      assert.ok(doc.articles.length > 0, `Procedimiento compartido '${id}' debe haber recibido sus artículos`);
      sharedArticlesFound += doc.articles.length;
    });
    assert.equal(sharedArticlesFound, 43, 'Los 15 procedimientos compartidos deben sumar exactamente 43 artículos');

    // B. Comprobar que no se sobrescribieron cambios humanos en asistencias-inasistencias
    const asistencias = mockDb.get('asistencias-inasistencias');
    assert.equal(asistencias.version, 2, 'No debe reiniciar versión humana');
    assert.equal(asistencias.versionHistory.length, 1, 'No debe borrar versionHistory');
    assert.equal(asistencias.requirements[0], 'Requisito personalizado por admin humano', 'No debe sobrescribir requisitos humanos');
    assert.equal(asistencias.lastReviewedBy.email, 'coordinador.humano@duoc.cl', 'No debe sobrescribir revisor humano');

    // C. Comprobar que no se reactivó trámite archivado ni borrador
    const seguro = mockDb.get('seguro-medico');
    assert.equal(seguro.status, 'archived', 'Trámite archivado no debe reactivarse a published');

    const reintegros = mockDb.get('reintegros');
    assert.equal(reintegros.status, 'draft', 'Borrador no debe pasarse a published');
  });

  it('10. La migración es 100% idempotente y determinista al repetirse', async () => {
    const { enrichExistingHelpProcedures } = await import('../scripts/migrateHelpContent.js');

    const mockDb = new Map();
    masterSeed.forEach((p) => mockDb.set(p.procedureId, { ...p }));

    const mockModel = {
      findOne: async ({ procedureId }) => {
        const doc = mockDb.get(procedureId);
        return doc ? { ...doc } : null;
      },
      create: async (doc) => {
        mockDb.set(doc.procedureId, { ...doc });
        return doc;
      },
      updateOne: async ({ procedureId }, { $set }) => {
        const existing = mockDb.get(procedureId);
        if (existing) Object.assign(existing, $set);
      },
    };

    // Segunda ejecución sobre una base que ya tiene todo
    const secondRun = await enrichExistingHelpProcedures({ HelpProcedure: mockModel }, masterSeed);

    assert.equal(secondRun.created, 0, 'Segunda ejecución no debe crear documentos');
    assert.equal(secondRun.articlesAdded, 0, 'Segunda ejecución no debe duplicar artículos');
    assert.equal(mockDb.size, 77, 'El total sigue siendo 77 trámites exactos');

    // Verificar que los artículos no se duplicaron
    let totalArticles = 0;
    mockDb.forEach((p) => {
      totalArticles += (p.articles || []).length;
    });
    assert.equal(totalArticles, 131, 'Los artículos deben ser exactamente 131 sin duplicación');
  });
});
