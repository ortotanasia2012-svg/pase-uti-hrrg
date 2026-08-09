import json
import os
from pathlib import Path
import ssl
import urllib.request
from playwright.sync_api import Playwright, sync_playwright

# Leemos las credenciales desde variables de entorno (GitHub Secrets)
TELEGRAM_BOT_TOKEN = os.getenv(
    "8827004702:AAEr2rJreRRbko7Y9N1l6aqKc3HxRjaTIcE"
)
TELEGRAM_CHAT_ID = os.getenv("5422204916")

HISTORIAL_FILE = Path("pacientes_vistos.json")


def enviar_notificacion_telegram(mensaje: str):
  """Envía la alerta a tu Telegram omitiendo la verificación SSL."""
  url = f"https://api.telegram.org/bot8827004702:AAEr2rJreRRbko7Y9N1l6aqKc3HxRjaTIcE/sendMessage"
  payload = json.dumps({
      "chat_id": 5422204916,
      "text": mensaje,
      "parse_mode": "Markdown",
  }).encode("utf-8")

  req = urllib.request.Request(
      url, data=payload, headers={"Content-Type": "application/json"}
  )
  ssl_context = ssl._create_unverified_context()

  try:
    with urllib.request.urlopen(req, context=ssl_context) as response:
      print("-> Alerta enviada por Telegram correctamente.")
  except Exception as e:
    print(f"Error al enviar notificación por Telegram: {e}")


def obtener_vistos() -> set:
  if HISTORIAL_FILE.exists():
    try:
      with open(HISTORIAL_FILE, "r", encoding="utf-8") as f:
        return set(json.load(f))
    except Exception:
      return set()
  return set()


def guardar_vistos(vistos: set):
  with open(HISTORIAL_FILE, "w", encoding="utf-8") as f:
    json.dump(list(vistos), f, ensure_ascii=False, indent=2)


def run(playwright: Playwright) -> None:
  browser = playwright.chromium.launch(
      headless=True,
      args=["--no-sandbox", "--disable-setuid-sandbox"],
  )
  # Definimos un User-Agent de navegador de escritorio común
  context = browser.new_context(
      user_agent=(
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
          " (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
      )
  )
  page = context.new_page()

  try:
    print("Iniciando sesión en la Historia Clínica...")
    page.goto(
        "https://hc.saludcorrientes.gob.ar/Account/Login?ReturnUrl=%2f",
        wait_until="networkidle",
        timeout=30000,
    )

    # Buscar el campo de usuario por id, nombre o tipo de input
    input_usuario = page.locator(
        '#Username, #Usuario, input[name="Username"], input[name="Usuario"],'
        ' input[type="text"]'
    ).first
    input_usuario.wait_for(state="visible", timeout=15000)
    input_usuario.fill("35898140")

    input_pass = page.locator(
        '#Password, #Contrasena, input[type="password"]'
    ).first
    input_pass.fill("35898140")

    # Seleccionar Ubicación si existe
    select_ubicacion = page.locator('select[name="UbicacionId"], select').first
    if select_ubicacion.is_visible():
      select_ubicacion.select_option("5")

    # Botón ingresar
    btn_login = page.locator(
        'button[type="submit"], input[type="submit"], button:has-text("Iniciar")'
    ).first
    btn_login.click()

    page.wait_for_load_state("networkidle")

    # Navegar a la sala de espera
    page.get_by_role("link", name="Sala de espera").click()
    page.wait_for_load_state("networkidle")

    page.get_by_role("button", name="En Espera").click()
    page.wait_for_timeout(3000)

    vistos = obtener_vistos()
    filas = page.locator("table tbody tr").all()
    nuevos_pacientes = []

    for fila in filas:
      texto_fila = fila.inner_text().strip()
      if "No se encontraron" in texto_fila or not texto_fila:
        continue
      if texto_fila not in vistos:
        nuevos_pacientes.append(texto_fila)
        vistos.add(texto_fila)

    if nuevos_pacientes:
      mensaje = (
          f"🚨 *¡Atención! {len(nuevos_pacientes)} nuevo(s) paciente(s) en"
          " espera:*\n\n"
      )
      for p in nuevos_pacientes:
        lineas = [line.strip() for line in p.split("\n") if line.strip()]
        mensaje += "👤 " + " | ".join(lineas) + "\n\n"

      enviar_notificacion_telegram(mensaje)
      guardar_vistos(vistos)
    else:
      print("-> Sin novedades en esta revisión.")

  except Exception as e:
    print(f"❌ Error durante la ejecución: {e}")
    page.screenshot(path="error.png")
    print("📸 Se ha guardado una captura de pantalla 'error.png'")
    raise e

  finally:
    context.close()
    browser.close()


if __name__ == "__main__":
  with sync_playwright() as playwright:
    run(playwright)
