#!/usr/bin/env python3
"""Check the public site without sending messages to the model."""
import os
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin
from xml.etree import ElementTree

import requests
from bs4 import BeautifulSoup

BASE = "https://kinokoholic.com"
PAGES = ("/", "/about/", "/work-history/", "/articles/", "/chat/", "/kinokomon/", "/kinokomon/agent/")
DATA = "/assets/data/shroomhunt/"


def check_page(path, html):
    soup = BeautifulSoup(html, "html.parser")
    ja = path.startswith("/ja/")
    counterpart = path[3:] if ja else "/ja" + path
    required = ["header.nav", "nav.nav__links", "main", "footer.footer",
                f'html[lang="{"ja" if ja else "en"}"]',
                f'a[data-lang-switch][href="{counterpart}"]']
    local = path[3:] if ja else path
    required += {
        "/": [".hero__main", ".mon-card img[loading=lazy]"],
        "/chat/": ["#chat-app", 'script[src*="chat.js"]'],
        "/articles/": [".writing-list__link"],
        "/kinokomon/": ["#fd-search-input", 'script[type=module][src*="fungi-dashboard.js"]'],
    }.get(local, [])
    for selector in required:
        if not soup.select_one(selector):
            raise ValueError("Missing " + selector)
    return soup


def probe(session, path):
    if path == "/api/chat":
        # An empty conversation exercises validation without consuming model quota.
        response = session.post(BASE + path, json={"messages": []}, timeout=20)
        if response.status_code != 400 or "messages" not in response.json().get("error", ""):
            raise ValueError(f"Unexpected chat validation response ({response.status_code})")
        return
    response = session.get(BASE + path, timeout=20)
    response.raise_for_status()
    if path == "/sitemap.xml":
        tree = ElementTree.fromstring(response.content)
        urls = {loc.text for loc in tree.findall("./{*}url/{*}loc")}
        if not all(BASE + p in urls for p in PAGES):
            raise ValueError("Missing core URLs in sitemap")
    elif path.startswith(DATA):
        if not response.json().get("snapshot"):
            raise ValueError("Missing dashboard snapshot")
    elif path.endswith("/"):
        soup = check_page(path, response.content)
        if path == "/":
            for image in soup.select(".mon-card img"):
                url = urljoin(BASE, image["src"])
                if not url.startswith(BASE + "/assets/images/"):
                    raise ValueError("Unexpected image URL")
                session.get(url, timeout=20).raise_for_status()
    elif not response.content:
        raise ValueError("Empty asset")


def report(results):
    lines = ["# kinokoholic.com health check", "", "| Check | Result |", "|---|---|"]
    for label, error in results:
        lines.append(f"| {label} | {'FAIL — ' + error if error else 'PASS'} |")
    return "\n".join(lines) + "\n"


def main():
    results = []
    for key in ("SITE_JS", "WORKER", "JEKYLL"):
        outcome = os.getenv("CHECK_" + key)
        if outcome:
            results.append((key, None if outcome == "success" else outcome))
    paths = [*PAGES, *("/ja" + p for p in PAGES), "/api/chat", "/sitemap.xml",
             DATA + "dashboard.json", DATA + "areas/index.json",
             "/assets/js/chat.js", "/assets/js/fungi-dashboard.js", "/assets/css/site.css",
             *("/assets/js/fungi/" + name + ".js" for name in ("data", "display", "map", "routing", "search"))]
    with requests.Session() as session:
        for path in paths:
            try:
                probe(session, path)
                results.append((path, None))
            except (requests.RequestException, ValueError, ElementTree.ParseError, KeyError, AttributeError) as exc:
                results.append((path, str(exc) or type(exc).__name__))
    output = report(results)
    print(output)
    stamp = datetime.now(timezone.utc).date()
    Path(f"/tmp/health-check-{stamp}.md").write_text(output, encoding="utf-8")
    return int(any(error for _, error in results))


if __name__ == "__main__":
    raise SystemExit(main())
