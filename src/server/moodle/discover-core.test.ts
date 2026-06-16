import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePublicConfig, buildLaunchTemplate } from "./discover-core";

// Payload REAL capturado de edisciplinas.usp.br (AJAX tool_mobile_get_public_config).
const USP = [
  {
    error: false,
    data: {
      wwwroot: "https://edisciplinas.usp.br",
      httpswwwroot: "https://edisciplinas.usp.br",
      sitename: "Moodle USP: e-Disciplinas",
      launchurl: "https://edisciplinas.usp.br/admin/tool/mobile/launch.php",
      enablemobilewebservice: 1,
      typeoflogin: 3,
    },
  },
];

test("parsePublicConfig: USP real → mobile habilitado, siteName e launchUrl", () => {
  const cfg = parsePublicConfig(USP);
  assert.deepEqual(cfg, {
    siteName: "Moodle USP: e-Disciplinas",
    launchUrl: "https://edisciplinas.usp.br/admin/tool/mobile/launch.php",
    mobileEnabled: true,
  });
});

test("parsePublicConfig: exception do REST (invalidtoken) → null (não é falso-negativo no AJAX)", () => {
  // Era o bug: tratar este payload como Moodle válido/ inválido erroneamente.
  assert.equal(
    parsePublicConfig({ exception: "moodle_exception", errorcode: "invalidtoken", message: "x" }),
    null,
  );
});

test("parsePublicConfig: AJAX error:true → null", () => {
  assert.equal(parsePublicConfig([{ error: true, exception: {} }]), null);
});

test("parsePublicConfig: não-Moodle (sem wwwroot/sitename) → null", () => {
  assert.equal(parsePublicConfig({ foo: 1 }), null);
  assert.equal(parsePublicConfig("<html>"), null);
  assert.equal(parsePublicConfig(null), null);
});

test("parsePublicConfig: mobile explicitamente desabilitado → mobileEnabled false", () => {
  const cfg = parsePublicConfig([
    { error: false, data: { wwwroot: "https://m.edu", sitename: "X", enablemobilewebservice: 0 } },
  ]);
  assert.equal(cfg?.mobileEnabled, false);
});

test("buildLaunchTemplate: usa launchurl do servidor; cai para o padrão se ausente", () => {
  assert.equal(
    buildLaunchTemplate("https://edisciplinas.usp.br/admin/tool/mobile/launch.php", "https://edisciplinas.usp.br"),
    "https://edisciplinas.usp.br/admin/tool/mobile/launch.php?service=moodle_mobile_app&passport=:passport&urlscheme=lumeon",
  );
  assert.equal(
    buildLaunchTemplate(null, "https://m.edu"),
    "https://m.edu/admin/tool/mobile/launch.php?service=moodle_mobile_app&passport=:passport&urlscheme=lumeon",
  );
});
