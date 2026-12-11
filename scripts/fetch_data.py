# -*- coding: utf-8 -*-
"""
Descarga el historial del Loto de Polla Chilena (6 de 41 + comodin) desde la
API interna del sitio oficial y lo guarda en data/draws.json + data/draws.js.

La API es la misma que usa https://www.polla.cl/es/view/resultados:
    POST /es/get/draw/results  {"gameId": "5271", "drawId": 5514}

El sitio oficial tiene resultados desde el sorteo 3803 (enero 2016).
Los sorteos anteriores existen en la API pero sin numeros, y se omiten.

Uso:
    python scripts/fetch_data.py            # incremental (ultimos sorteos)
    python scripts/fetch_data.py --full     # backfill 3803 -> ultimo
    python scripts/fetch_data.py --from 3803 --to 5520

Requiere Python 3.9+ (solo libreria estandar).
"""

import argparse
import json
import random
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

API_URL = "https://www.polla.cl/es/get/draw/results"
GAME_ID = "5271"  # LOTO en polla.cl
FIRST_DRAW = 3803  # primer sorteo con resultados en el sitio oficial
MAX_DRAWS = 41
MAIN_COUNT = 6
PRIZE_CATEGORIES = 8  # Loto: 6, 5+C, 5, 4+C, 4, 3+C, 3, 2+C
CHILE_TZ = ZoneInfo("America/Santiago")

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
JSON_FILE = DATA_DIR / "draws.json"
JS_FILE = DATA_DIR / "draws.js"
CACHE_DIR = DATA_DIR / "cache"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0 Safari/537.36",
    "Accept": "application/json, text/javascript, */*; q=0.01",
    "Accept-Language": "es-CL,es;q=0.9,en;q=0.8",
    "Content-Type": "application/json; charset=utf-8",
    "Origin": "https://www.polla.cl",
    "Referer": "https://www.polla.cl/es/view/resultados",
    "X-Requested-With": "XMLHttpRequest",
}


def log(msg):
    print(msg, flush=True)


def post_draw(draw_id, retries=5):
    """Pide un sorteo. Devuelve dict o None si el sorteo no existe/vacio."""
    payload = json.dumps({"gameId": GAME_ID, "drawId": draw_id}).encode("utf-8")
    last_err = None
    for attempt in range(1, retries + 1):
        req = urllib.request.Request(API_URL, data=payload, headers=HEADERS, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                raw = resp.read().decode("utf-8")
            return json.loads(raw)
        except urllib.error.HTTPError as e:
            last_err = e
            if e.code in (403, 429, 500, 502, 503, 504) and attempt < retries:
                wait = min(60, 3 * attempt * attempt) + random.random() * 2
                log(f"  ! HTTP {e.code} en #{draw_id}; espero {wait:.0f}s")
                time.sleep(wait)
                continue
            break
        except (urllib.error.URLError, TimeoutError, ValueError) as e:
            last_err = e
            if attempt < retries:
                wait = min(30, 2 * attempt) + random.random()
                log(f"  ! {type(e).__name__} en #{draw_id}; espero {wait:.0f}s")
                time.sleep(wait)
                continue
            break
    log(f"  ! sin respuesta para #{draw_id}: {last_err}")
    return None


def parse_prizes(payload):
    """Montos de las 8 categorias del Loto: [ganadores, premio, acumulado?]."""
    if not payload:
        return None
    prizes = payload.get("prizes") or []
    by_cat = {}
    for item in prizes:
        if not isinstance(item, dict):
            continue
        cid = (item.get("id") or {}).get("categoryCd")
        if not isinstance(cid, int) or not (1 <= cid <= PRIZE_CATEGORIES):
            continue
        try:
            winners = int(item.get("winners") or 0)
            divident = int(item.get("divident") or 0)
            jackpot = int(item.get("jackpot") or 0)
        except (TypeError, ValueError):
            continue
        entry = [max(0, winners), max(0, divident)]
        if jackpot > 0:
            entry.append(jackpot)
        by_cat[cid] = entry

    if len(by_cat) < PRIZE_CATEGORIES:
        return None
    return [by_cat[i] for i in range(1, PRIZE_CATEGORIES + 1)]


def parse_draw(payload):
    """Extrae {n,d,x,c} del JSON de la API. Devuelve None si no hay numeros."""
    if not payload:
        return None
    results = payload.get("results") or []
    if len(results) < MAIN_COUNT:
        return None

    ordered = sorted(results, key=lambda r: r.get("order", 0))
    ordered = [r for r in ordered if r.get("number") not in (None, "")]

    try:
        main = [int(r["number"]) for r in ordered[:MAIN_COUNT]]
        comodin = int(ordered[MAIN_COUNT]["number"]) if len(ordered) > MAIN_COUNT else None
    except (KeyError, TypeError, ValueError):
        return None

    if len(main) != MAIN_COUNT or len(set(main)) != MAIN_COUNT:
        return None
    if any(not (1 <= v <= MAX_DRAWS) for v in main):
        return None
    if comodin is not None and not (1 <= comodin <= MAX_DRAWS):
        comodin = None

    ms = payload.get("drawDate")
    if not ms:
        return None
    # drawDate viene a medianoche UTC del dia siguiente al sorteo local.
    date = datetime.fromtimestamp(int(ms) / 1000, tz=CHILE_TZ).strftime("%Y-%m-%d")

    n = int(payload.get("drawNumber") or 0)
    if n <= 0:
        return None

    draw = {"n": n, "d": date, "x": sorted(main), "c": comodin}
    prizes = parse_prizes(payload)
    if prizes:
        draw["p"] = prizes
    return draw


def load_existing():
    if not JSON_FILE.exists():
        return []
    try:
        data = json.loads(JSON_FILE.read_text(encoding="utf-8"))
        return data.get("draws", [])
    except (ValueError, OSError):
        return []


def find_last(existing):
    return max((d["n"] for d in existing), default=0)


def fetch_range(start, end, existing, stop_after_empty=3):
    """Descarga [start, end] y devuelve dict {n: draw}. Para tras 3 vacios."""
    by_n = {d["n"]: d for d in existing}
    empty_run = 0
    fetched = 0
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    for n in range(start, end + 1):
        if n in by_n:
            continue

        cache = CACHE_DIR / f"{n}.json"
        if cache.exists():
            payload = json.loads(cache.read_text(encoding="utf-8"))
            draw = parse_draw(payload)
        else:
            payload = post_draw(n)
            draw = parse_draw(payload)
            if draw is not None:
                cache.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            time.sleep(0.28 + random.random() * 0.22)

        if draw is None:
            empty_run += 1
            if empty_run >= stop_after_empty and n >= end - 2:
                log(f"  {empty_run} sorteos sin resultados seguidos; fin en #{n}")
                break
            continue

        empty_run = 0
        by_n[draw["n"]] = draw
        fetched += 1
        if fetched % 25 == 0:
            log(f"  {fetched} nuevos (ultimo #{draw['n']} {draw['d']})")
        if fetched % 200 == 0:
            time.sleep(1.5)

    return by_n, fetched


def validate(draws):
    problems = []
    if len(draws) < 100:
        problems.append(f"muy pocos sorteos: {len(draws)}")

    seen = set()
    prev_n = None
    prev_d = None
    for d in draws:
        n = d.get("n")
        if not n or n in seen:
            problems.append(f"sorteo duplicado o sin numero: {n}")
            break
        seen.add(n)
        if prev_n is not None and n <= prev_n:
            problems.append(f"orden roto en #{n}")
            break
        prev_n = n

        date = d.get("d", "")
        if len(date) != 10 or date[4] != "-" or date[7] != "-":
            problems.append(f"#{n} con fecha invalida: {date}")
            break
        if prev_d is not None and date < prev_d:
            problems.append(f"fecha retrocede en #{n}")
            break
        prev_d = date

        x = d.get("x") or []
        if len(x) != MAIN_COUNT or len(set(x)) != MAIN_COUNT:
            problems.append(f"#{n} sin 6 numeros unicos")
            break
        if any(not isinstance(v, int) or not (1 <= v <= MAX_DRAWS) for v in x):
            problems.append(f"#{n} con numeros fuera de rango")
            break
        c = d.get("c")
        if c is not None and (not isinstance(c, int) or not (1 <= c <= MAX_DRAWS)):
            problems.append(f"#{n} con comodin invalido")
            break

        p = d.get("p")
        if p is not None:
            if not isinstance(p, list) or len(p) != PRIZE_CATEGORIES:
                problems.append(f"#{n} con premios incompletos")
                break
            for entry in p:
                if (
                    not isinstance(entry, list)
                    or len(entry) not in (2, 3)
                    or any(not isinstance(v, int) or v < 0 for v in entry)
                ):
                    problems.append(f"#{n} con premios invalidos")
                    break

    if problems:
        raise ValueError("; ".join(problems))
    return True


def write_outputs(draws):
    draws = sorted(draws, key=lambda d: d["n"])
    validate(draws)

    meta = {
        "source": "https://www.polla.cl/es/get/draw/results",
        "game": "Loto (6/41 + comodin)",
        "official": True,
        "fetched_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "total": len(draws),
        "first_draw": draws[0]["n"],
        "first_date": draws[0]["d"],
        "last_draw": draws[-1]["n"],
        "last_date": draws[-1]["d"],
    }

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    base = {"meta": meta, "draws": draws}
    JSON_FILE.write_text(json.dumps(base, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    js_meta = json.dumps(meta, ensure_ascii=False, separators=(",", ":"))
    js_data = json.dumps(draws, ensure_ascii=False, separators=(",", ":"))
    JS_FILE.write_text(
        "// Generado por scripts/fetch_data.py - fuente oficial: polla.cl\n"
        f"// {meta['total']} sorteos, #{meta['first_draw']} ({meta['first_date']}) a "
        f"#{meta['last_draw']} ({meta['last_date']})\n"
        f"window.LOTO_META = {js_meta};\n"
        f"window.LOTO_DATA = {js_data};\n",
        encoding="utf-8",
    )
    log(f"OK: {meta['total']} sorteos, #{meta['first_draw']} a #{meta['last_draw']}")
    return meta


def backfill_prizes(draws):
    """Completa el campo p (premios) de los sorteos que no lo tengan."""
    missing = [d for d in draws if "p" not in d]
    total = len(missing)
    log(f"Sorteos sin premios: {total}")
    if not total:
        return 0

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    done = 0

    for d in missing:
        n = d["n"]
        cache = CACHE_DIR / f"{n}.json"
        payload = None
        if cache.exists():
            try:
                payload = json.loads(cache.read_text(encoding="utf-8"))
            except (ValueError, OSError):
                payload = None

        if payload is None:
            payload = post_draw(n)
            if payload:
                try:
                    cache.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
                except OSError:
                    pass
            time.sleep(0.28 + random.random() * 0.22)

        prizes = parse_prizes(payload)
        if prizes:
            d["p"] = prizes
            done += 1

        if done and done % 50 == 0:
            write_outputs(draws)
            log(f"  {done}/{total} con premios (ultimo #{n})")
        if done and done % 400 == 0:
            time.sleep(2)

    write_outputs(draws)
    log(f"OK: premios agregados a {done} sorteos")
    return done


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--full", action="store_true", help="backfill desde 3803")
    ap.add_argument("--prizes", action="store_true", help="completar premios por categoria")
    ap.add_argument("--from", dest="from_n", type=int)
    ap.add_argument("--to", dest="to_n", type=int)
    args = ap.parse_args()

    existing = load_existing()
    last = find_last(existing)
    log(f"Datos actuales: {len(existing)} sorteos" + (f", ultimo #{last}" if last else ""))

    if args.prizes:
        if not existing:
            log("ERROR: no hay sorteos", file=sys.stderr)
            return 1
        if backfill_prizes(existing) == 0 and not any("p" in d for d in existing):
            return 1
        return 0

    if args.full:
        start = args.from_n or FIRST_DRAW
        end = args.to_n or (last + 12 if last else 5520)
    elif args.from_n:
        start = args.from_n
        end = args.to_n or last + 12
    else:
        start = max(FIRST_DRAW, last - 1) if last else FIRST_DRAW
        end = args.to_n or (last + 10 if last else 5520)

    log(f"Rango a consultar: #{start} -> #{end}")
    by_n, fetched = fetch_range(start, end, existing)

    if not by_n:
        log("ERROR: no hay sorteos para escribir", file=sys.stderr)
        return 1

    if fetched == 0:
        log("Sin sorteos nuevos; no se reescribe el archivo.")
        return 0

    draws = list(by_n.values())
    try:
        meta = write_outputs(draws)
    except ValueError as e:
        log(f"ERROR: datos rechazados: {e}", file=sys.stderr)
        return 1

    return 0 if meta else 1


if __name__ == "__main__":
    sys.exit(main())
