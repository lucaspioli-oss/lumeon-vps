import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mapModulesToMaterials,
  mapModulesToActivities,
  classifyMaterialKind,
  datesByDataId,
  type MappedMaterial,
  type MappedActivity,
} from "./content-core";

/**
 * Fixtures derivadas dos dumps REAIS (edisciplinas.usp.br, Moodle 4.4.12+, PII
 * redigida). Shapes confirmados: módulo resource com contents[].file + fileurl
 * pluginfile; assign/quiz com dates[] (dataid estável); url sem arquivo; folder
 * multi-arquivo; label/forum a ignorar.
 */
const SECTIONS: unknown[] = [
  {
    name: "Apresentação",
    modules: [
      // resource (slides) — vira material kind=slide (nome tem "Slides"/"Aula")
      {
        id: 5674650,
        name: "Slides de Aula",
        instance: 3252410,
        modname: "resource",
        url: "https://edisciplinas.usp.br/mod/resource/view.php?id=5674650",
        dates: [],
        contents: [
          {
            type: "file",
            filename: "01-2025-Aula -- Fundamentos da Perfuração.pdf",
            filepath: "/",
            filesize: 8750555,
            fileurl:
              "https://edisciplinas.usp.br/webservice/pluginfile.php/8784218/mod_resource/content/2/01-2025-Aula.pdf?forcedownload=1",
            timemodified: 1741880267,
            mimetype: "application/pdf",
          },
        ],
      },
      // label — IGNORADO
      { id: 5674000, name: "Bem-vindos", modname: "label", contents: [] },
      // resource "Plano de Ensino" — vira material kind=syllabus
      {
        id: 5674651,
        name: "Plano de Ensino 2025",
        instance: 3252411,
        modname: "resource",
        url: "https://edisciplinas.usp.br/mod/resource/view.php?id=5674651",
        contents: [
          {
            type: "file",
            filename: "plano-de-ensino.pdf",
            filepath: "/",
            filesize: 120000,
            fileurl: "https://edisciplinas.usp.br/webservice/pluginfile.php/1/mod_resource/content/1/plano.pdf",
            timemodified: 1740000000,
            mimetype: "application/pdf",
          },
        ],
      },
    ],
  },
  {
    name: "Avaliações",
    modules: [
      // assign com dates[] reais — vira activity assignment
      {
        id: 5822162,
        name: "Lista de Fluidos de Perfuração (Nota)",
        instance: 521726,
        modname: "assign",
        url: "https://edisciplinas.usp.br/mod/assign/view.php?id=5822162",
        dates: [
          { label: "Aberto:", timestamp: 1747623600, dataid: "allowsubmissionsfromdate" },
          { label: "Vencimento:", timestamp: 1749524340, dataid: "duedate" },
        ],
      },
      // folder com 2 arquivos — 2 materials, sourceKeys distintos
      {
        id: 5900001,
        name: "Listas de Exercícios",
        instance: 4000001,
        modname: "folder",
        url: "https://edisciplinas.usp.br/mod/folder/view.php?id=5900001",
        contents: [
          { type: "file", filename: "lista1.pdf", filepath: "/", filesize: 1000, fileurl: "https://edisciplinas.usp.br/webservice/pluginfile.php/2/mod_folder/content/0/lista1.pdf", timemodified: 1742000000, mimetype: "application/pdf" },
          { type: "file", filename: "lista2.pdf", filepath: "/sub/", filesize: 2000, fileurl: "https://edisciplinas.usp.br/webservice/pluginfile.php/2/mod_folder/content/0/sub/lista2.pdf", timemodified: 1742000001, mimetype: "application/pdf" },
        ],
      },
    ],
  },
  {
    name: "Questionários",
    modules: [
      // quiz com dates[] reais — vira activity quiz
      {
        id: 5750681,
        name: "Atividade 1 - Questionário 1",
        instance: 211972,
        modname: "quiz",
        url: "https://edisciplinas.usp.br/mod/quiz/view.php?id=5750681",
        dates: [
          { label: "Aberto:", timestamp: 1741748400, dataid: "timeopen" },
          { label: "Fechado:", timestamp: 1743649140, dataid: "timeclose" },
        ],
      },
      // forum — IGNORADO
      { id: 5750000, name: "Dúvidas", instance: 999, modname: "forum" },
      // url externa — material kind=link, sem arquivo
      {
        id: 5751000,
        name: "Vídeo complementar",
        instance: 1000,
        modname: "url",
        url: "https://edisciplinas.usp.br/mod/url/view.php?id=5751000",
        contents: [{ type: "url", fileurl: "https://youtu.be/exemplo" }],
      },
    ],
  },
];

const byKey = (arr: MappedMaterial[]) => new Map(arr.map((m) => [m.sourceKey, m]));

test("mapModulesToMaterials: classifica por modname e ignora label/forum/assign/quiz", () => {
  const mats = mapModulesToMaterials(SECTIONS);
  // 2 resources + 2 arquivos do folder + 1 url = 5 materiais
  assert.equal(mats.length, 5);
  const k = byKey(mats);

  const slide = k.get("cm5674650:/01-2025-Aula -- Fundamentos da Perfuração.pdf");
  assert.ok(slide, "material de slides presente");
  assert.equal(slide!.kind, "slide");
  assert.equal(slide!.moodleModuleId, "cm5674650");
  assert.equal(slide!.fileSize, 8750555);
  assert.equal(slide!.timemodified, 1741880267);
  assert.equal(slide!.sectionName, "Apresentação");
  assert.match(slide!.fileUrl!, /pluginfile\.php/);

  assert.equal(k.get("cm5674651:/plano-de-ensino.pdf")!.kind, "syllabus");

  // folder: 2 arquivos, sourceKeys distintos por filepath
  assert.ok(k.has("cm5900001:/lista1.pdf"));
  assert.ok(k.has("cm5900001:/sub/lista2.pdf"));
  assert.equal(k.get("cm5900001:/lista1.pdf")!.title, "lista1.pdf"); // multi-arquivo → título = filename

  // url externa
  const link = k.get("cm5751000:self");
  assert.ok(link);
  assert.equal(link!.kind, "link");
  assert.equal(link!.fileName, null);
  assert.equal(link!.fileUrl, "https://youtu.be/exemplo");

  // positions únicas e contíguas
  assert.deepEqual([...new Set(mats.map((m) => m.position))].sort((a, b) => a - b), [0, 1, 2, 3, 4]);
});

test("mapModulesToActivities: assign/quiz com prazos vindos de dates[] (dataid)", () => {
  const acts = mapModulesToActivities(SECTIONS);
  assert.equal(acts.length, 2);
  const a = acts.find((x) => x.type === "assignment")!;
  const q = acts.find((x) => x.type === "quiz")!;

  assert.equal(a.moodleInstanceId, 521726); // == module.instance == assign.id
  assert.equal(a.moodleModuleId, "cm5822162");
  assert.equal(a.openDate, new Date(1747623600 * 1000).toISOString());
  assert.equal(a.dueDate, "2025-06-10T02:59:00.000Z"); // 1749524340 (valida a conversão)
  assert.equal(a.closeDate, null); // cutoffdate ausente → null

  assert.equal(q.moodleInstanceId, 211972);
  assert.equal(q.openDate, new Date(1741748400 * 1000).toISOString());
  assert.equal(q.dueDate, "2025-04-03T02:59:00.000Z"); // timeclose 1743649140
  assert.equal(q.closeDate, q.dueDate); // quiz: dueDate == closeDate
});

test("tolerância a shapes inesperados (sem estourar)", () => {
  assert.deepEqual(mapModulesToMaterials(null), []);
  assert.deepEqual(mapModulesToMaterials([{ name: "x" }]), []); // seção sem modules
  assert.deepEqual(mapModulesToActivities([{ modules: [{ modname: "assign" }] }]), []); // sem id/instance
  // módulo material sem id é pulado
  assert.deepEqual(mapModulesToMaterials([{ modules: [{ modname: "resource", contents: [] }] }]), []);
  // dates[] ausente em activity → datas null, mas a atividade ainda é mapeada
  const a = mapModulesToActivities([
    { modules: [{ id: 1, instance: 9, modname: "assign", name: "X" }] },
  ]);
  assert.equal(a.length, 1);
  assert.equal(a[0].dueDate, null);
});

test("classifyMaterialKind: regra de buckets", () => {
  assert.equal(classifyMaterialKind({ modname: "url", title: "qualquer", sectionName: null, mimeType: null, fileName: null }), "link");
  assert.equal(classifyMaterialKind({ modname: "resource", title: "Cronograma da disciplina", sectionName: null, mimeType: "application/pdf", fileName: "x.pdf" }), "syllabus");
  assert.equal(classifyMaterialKind({ modname: "resource", title: "Apresentação 3", sectionName: null, mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", fileName: "a.pptx" }), "slide");
  assert.equal(classifyMaterialKind({ modname: "resource", title: "Artigo base", sectionName: "Leituras", mimeType: "application/pdf", fileName: "artigo.pdf" }), "reading");
  assert.equal(classifyMaterialKind({ modname: "resource", title: "planilha", sectionName: null, mimeType: "application/zip", fileName: "dados.zip" }), "other");
});

test("datesByDataId: extrai mapa dataid→timestamp", () => {
  assert.deepEqual(
    datesByDataId({ dates: [{ dataid: "duedate", timestamp: 100 }, { dataid: "x", timestamp: 200 }] }),
    { duedate: 100, x: 200 },
  );
  assert.deepEqual(datesByDataId({}), {});
  assert.deepEqual(datesByDataId({ dates: "nope" }), {});
});

// silencia "unused" em type-only imports usados acima
void (null as unknown as MappedActivity);
