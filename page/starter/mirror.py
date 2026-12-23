"""Smart mirror: clock, weather, and hold-to-talk questions answered by Claude.
The microphone is on only while you hold the space bar or the screen (15 s at most)."""
import json, os, subprocess, tempfile, time, urllib.request
from datetime import datetime
import anthropic
from flask import Flask, jsonify, request
from vosk import KaldiRecognizer, Model

LATITUDE, LONGITUDE = 51.51, -0.13   # change to your home
MODEL = "claude-haiku-5-5"           # the low-cost Claude model
MIC = "default"                      # or a device from "arecord -L", like plughw:CARD=C270,DEV=0
SKY = {0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Cloudy", 45: "Fog", 48: "Fog",
       51: "Drizzle", 61: "Rain", 71: "Snow", 80: "Showers", 95: "Thunderstorm"}

app = Flask(__name__)
app.config["TRUSTED_HOSTS"] = ["127.0.0.1"]
speech = Model(os.path.join(os.path.dirname(os.path.abspath(__file__)), "model"))
recorder = sound = voice = None
weather = {"text": "", "time": 0}

def get_weather():
    if time.time() - weather["time"] > 900:     # ask at most every 15 minutes
        url = (f"https://api.open-meteo.com/v1/forecast?latitude={LATITUDE}&longitude={LONGITUDE}"
               "&current=temperature_2m,weather_code&timezone=auto")
        try:
            now = json.load(urllib.request.urlopen(url, timeout=10))["current"]
            code = now["weather_code"]          # 63 (heavier rain) uses the word for 61, and so on
            sky = SKY[max(k for k in SKY if k <= code)]
            weather.update(text=f"{round(now['temperature_2m'])}°C  {sky}", time=time.time())
        except (OSError, ValueError, KeyError):
            return "Weather unavailable"
    return weather["text"]

def ask_claude(question):
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return "No API key. Set ANTHROPIC_API_KEY and start me again."
    system = ("You are a friendly smart mirror. Your answer is read aloud: use one to three short, plain "
              "sentences, no lists or symbols. The question comes from speech recognition, so allow for "
              f"misheard words. Now: {datetime.now():%A %d %B %Y, %H:%M}. Weather: {get_weather()}.")
    try:
        reply = anthropic.Anthropic(timeout=30, max_retries=1).messages.create(
            model=MODEL, max_tokens=1000, output_config={"effort": "low"},
            system=system, messages=[{"role": "user", "content": question}])
    except anthropic.AuthenticationError:
        return "The API key was not accepted."
    except anthropic.APIConnectionError:
        return "I can't reach the internet."
    except anthropic.APIStatusError as error:
        return f"Claude returned an error: {error.message}"
    text = "".join(block.text for block in reply.content if block.type == "text")
    return text if text and reply.stop_reason != "refusal" else "Sorry, I can't answer that one."

@app.before_request
def only_our_page():        # other web sites cannot send this header, so they cannot use the microphone
    if request.method == "POST" and request.headers.get("X-Mirror") != "1":
        return "Forbidden", 403

@app.post("/start")
def start():
    global recorder, sound
    for old in (recorder, voice):               # stop talking before listening
        if old and old.poll() is None:
            old.terminate()
    sound = tempfile.TemporaryFile()            # nameless file: gone as soon as it is closed
    recorder = subprocess.Popen(["arecord", "-q", "-D", MIC, "-t", "raw", "-f", "S16_LE",
                                 "-r", "16000", "-c", "1", "-d", "15"], stdout=sound)
    return jsonify(ok=True)

@app.post("/stop")
def stop():
    global voice
    time.sleep(0.3)                             # catch the end of the last word
    if recorder.poll():
        return jsonify(question="", answer="The microphone did not work. Is it plugged in?")
    recorder.terminate()                        # microphone off
    recorder.wait()
    sound.seek(0)
    listener = KaldiRecognizer(speech, 16000)
    listener.AcceptWaveform(sound.read())
    sound.close()
    question = json.loads(listener.FinalResult())["text"]
    if not question:
        return jsonify(question="", answer="I didn't hear anything. Hold, speak, then let go.")
    answer = ask_claude(question)
    voice = subprocess.Popen(["espeak-ng", "-s", "150", "--stdin"], stdin=subprocess.PIPE)
    voice.stdin.write(answer.encode())
    voice.stdin.close()                         # espeak-ng now talks in the background
    return jsonify(question=question, answer=answer)

@app.get("/weather")
def show_weather():
    return jsonify(text=get_weather())

@app.get("/")
def page():
    return """<!doctype html><html lang="en"><meta charset="utf-8"><title>Mirror</title><style>
body{background:#000;color:#fff;font-family:sans-serif;height:100vh;margin:0;padding:5vmin;box-sizing:border-box;
 display:flex;flex-direction:column;cursor:none;user-select:none;touch-action:none}
#time{font-size:18vmin;font-weight:200}#date,#weather{font-size:5vmin}
#question{margin-top:auto;font-size:3.5vmin;color:#aaa}#answer{font-size:5vmin;min-height:25vmin}</style>
<div id="time"></div><div id="date"></div><div id="weather"></div>
<div id="question"></div><div id="answer">Hold space or the screen to talk</div><script>
const show = (id, text) => document.getElementById(id).textContent = text;
const post = path => fetch(path, {method: "POST", headers: {"X-Mirror": "1"}});
function clock() {
  const now = new Date();
  show("time", now.toLocaleTimeString([], {timeStyle: "short"}));
  show("date", now.toLocaleDateString([], {weekday: "long", day: "numeric", month: "long"}));
}
const sky = () => fetch("/weather").then(r => r.json()).then(w => show("weather", w.text)).catch(() => {});
clock(); setInterval(clock, 1000); sky(); setInterval(sky, 60000);
let started = null, busy = false;
function talk() {
  if (busy || started) return;
  show("question", ""); show("answer", "Listening...");
  started = post("/start");
}
async function done() {
  if (busy || !started) return;
  busy = true; show("answer", "Thinking...");
  try {
    await started;
    const reply = await (await post("/stop")).json();
    show("question", reply.question); show("answer", reply.answer);
  } catch { show("answer", "Something went wrong. Is mirror.py still running?"); }
  busy = false; started = null;
}
addEventListener("keydown", e => { if (e.code === "Space") { e.preventDefault(); talk(); } });
addEventListener("keyup", e => { if (e.code === "Space") done(); });
addEventListener("pointerdown", talk);
for (const name of ["pointerup", "pointercancel", "blur"]) addEventListener(name, done);
</script></html>"""

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8080)
