import { sendTrialStartEmail } from "../src/lib/email";

async function main() {
  try {
    await sendTrialStartEmail("andrea.b.franco1@gmail.com", "monthly");
    console.log("✅ Email de trial enviado para andrea.b.franco1@gmail.com");
  } catch (err) {
    console.error("❌ Falha ao enviar:", err);
    process.exit(1);
  }
}

main();
