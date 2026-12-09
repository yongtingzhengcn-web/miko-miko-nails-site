#!/usr/bin/env python3
"""Local Stripe Checkout for the Miko Miko bag.

Prices are read from assets/sets.js on the server. The browser only sends
slug / size / shape / qty — never a price. Secret key stays in .env or the
Stripe CLI config; it is never sent to the page.

  STRIPE_SECRET_KEY=sk_test_... python3 server/checkout.py
  open http://127.0.0.1:4242/bag.html
"""
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = int(os.environ.get("PORT", "4242"))
SIZES = {"XS", "S", "M", "L"}
SHAPES = {"Medium almond", "Short almond", "Medium coffin", "Short squoval", "Classic oval"}


def load_key():
    key = os.environ.get("STRIPE_SECRET_KEY", "").strip()
    if key:
        return key
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            name, value = line.split("=", 1)
            if name.strip() == "STRIPE_SECRET_KEY":
                return value.strip().strip('"').strip("'")
    cfg = Path.home() / ".config" / "stripe" / "config.toml"
    if cfg.exists():
        text = cfg.read_text()
        live = os.environ.get("STRIPE_LIVE") == "1"
        field = "live_mode_api_key" if live else "test_mode_api_key"
        m = re.search(rf'{field}\s*=\s*"([^"]+)"', text)
        if m:
            return m.group(1)
    return ""


def load_catalog():
    text = (ROOT / "assets" / "sets.js").read_text()
    catalog = {}
    for m in re.finditer(r"\{slug:'([^']+)',[^}]*?name:'([^']+)', price:([0-9.]+)", text):
        catalog[m.group(1)] = {"name": m.group(2), "cents": int(round(float(m.group(3)) * 100))}
    kit = re.search(r"MM_KIT = \{slug:'sizing-kit', name:'([^']+)', price:([0-9.]+)", text)
    if kit:
        catalog["sizing-kit"] = {"name": kit.group(1), "cents": int(round(float(kit.group(2)) * 100))}
    return catalog


def quote(priced):
    """priced: list of {cents, qty, kit}. Returns sub, discount, total in cents."""
    units, extras, sets = [], 0, 0
    for item in priced:
        if item["kit"]:
            extras += item["cents"] * item["qty"]
        else:
            sets += item["qty"]
            units.extend([item["cents"]] * item["qty"])
    units.sort()
    free_n = len(units) // 3
    discount = sum(units[:free_n])
    sub = extras + sum(units)
    return sub, discount, sub - discount, free_n, sets


def stripe_form(path, fields, key):
    body = urllib.parse.urlencode(fields, doseq=True).encode()
    req = urllib.request.Request(
        "https://api.stripe.com" + path,
        data=body,
        headers={"Authorization": "Bearer " + key},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            return json.loads(res.read().decode())
    except urllib.error.HTTPError as e:
        detail = e.read().decode()
        try:
            msg = json.loads(detail)["error"]["message"]
        except Exception:
            msg = detail[:300]
        raise RuntimeError(msg) from e


def build_session(payload, key, origin):
    catalog = load_catalog()
    items = payload.get("items") or []
    if not items:
        raise ValueError("Bag is empty")
    priced = []
    fields = []
    for i, raw in enumerate(items):
        slug = str(raw.get("slug") or "")
        product = catalog.get(slug)
        if not product:
            raise ValueError("Unknown set: " + slug)
        try:
            qty = int(raw.get("qty") or 0)
        except (TypeError, ValueError):
            raise ValueError("Bad quantity")
        if qty < 1 or qty > 10:
            raise ValueError("Quantity must be 1–10")
        kit = slug == "sizing-kit"
        size = "" if kit else str(raw.get("size") or "S")
        shape = "" if kit else str(raw.get("shape") or "Medium almond")
        if not kit and (size not in SIZES or shape not in SHAPES):
            raise ValueError("Unknown size or shape")
        desc = "Sizing kit" if kit else (size + " · " + shape)
        priced.append({"cents": product["cents"], "qty": qty, "kit": kit})
        fields += [
            (f"line_items[{i}][quantity]", qty),
            (f"line_items[{i}][price_data][currency]", "usd"),
            (f"line_items[{i}][price_data][unit_amount]", product["cents"]),
            (f"line_items[{i}][price_data][product_data][name]", product["name"]),
            (f"line_items[{i}][price_data][product_data][description]", desc),
        ]
    sub, discount, total, free_n, sets = quote(priced)
    if total < 50:
        raise ValueError("Stripe needs at least $0.50")
    if discount:
        coupon = stripe_form("/v1/coupons", [
            ("amount_off", discount),
            ("currency", "usd"),
            ("duration", "once"),
            ("max_redemptions", 1),
            ("name", "3rd set free"),
        ], key)
        fields.append(("discounts[0][coupon]", coupon["id"]))
    email = str(payload.get("email") or "").strip()
    name = str(payload.get("name") or "").strip()[:80]
    if email:
        fields.append(("customer_email", email))
    fields += [
        ("mode", "payment"),
        ("success_url", origin + "/success.html?session_id={CHECKOUT_SESSION_ID}"),
        ("cancel_url", origin + "/bag.html"),
        ("shipping_address_collection[allowed_countries][0]", "US"),
        ("shipping_address_collection[allowed_countries][1]", "GB"),
        ("shipping_address_collection[allowed_countries][2]", "CA"),
        ("shipping_address_collection[allowed_countries][3]", "AU"),
        ("metadata[customer_name]", name),
        ("metadata[sets]", sets),
        ("metadata[free_sets]", free_n),
        ("metadata[express]", "included" if sets >= 3 else "4.99"),
    ]
    if 0 < sets < 3:
        fields += [
            ("shipping_options[0][shipping_rate_data][type]", "fixed_amount"),
            ("shipping_options[0][shipping_rate_data][display_name]", "Express, 7–10 days"),
            ("shipping_options[0][shipping_rate_data][fixed_amount][amount]", 499),
            ("shipping_options[0][shipping_rate_data][fixed_amount][currency]", "usd"),
        ]
    session = stripe_form("/v1/checkout/sessions", fields, key)
    return {"url": session["url"], "total": total, "discount": discount}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_POST(self):
        if self.path.split("?", 1)[0] != "/api/checkout":
            self.send_error(404)
            return
        length = int(self.headers.get("Content-Length") or 0)
        if length > 20_000:
            self._json(413, {"error": "Request too large"})
            return
        try:
            payload = json.loads(self.rfile.read(length) or b"{}")
        except json.JSONDecodeError:
            self._json(400, {"error": "Bad JSON"})
            return
        key = load_key()
        if not key:
            self._json(503, {"error": "No Stripe key. Put STRIPE_SECRET_KEY in Redesign/.env — don't paste it in chat."})
            return
        origin = "http://" + self.headers.get("Host", "127.0.0.1:%d" % PORT)
        try:
            result = build_session(payload, key, origin)
        except ValueError as e:
            self._json(400, {"error": str(e)})
            return
        except RuntimeError as e:
            self._json(502, {"error": str(e)})
            return
        self._json(200, result)

    def _json(self, code, obj):
        raw = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, format, *args):
        print("%s %s" % (self.address_string(), format % args))


def main():
    os.chdir(ROOT)
    httpd = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print("Miko checkout on http://127.0.0.1:%d/bag.html" % PORT)
    print("Stripe key: %s" % ("loaded" if load_key() else "MISSING"))
    httpd.serve_forever()


if __name__ == "__main__":
    main()
