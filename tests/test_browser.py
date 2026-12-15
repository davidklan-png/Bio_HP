"""Run against a Jekyll build with Playwright. All requests stay local."""
import json
import os
import unittest
from pathlib import Path
from urllib.parse import urlparse, unquote
from xml.etree import ElementTree

from playwright.sync_api import sync_playwright, expect

ROOT = Path(os.getenv("SITE_DIR", "_site")).resolve()
HOST = "http://localhost:43182"
PAGES = ["/" + f.relative_to(ROOT).as_posix()[:-10] for f in ROOT.rglob("index.html")]


class Site(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(channel=os.getenv("BROWSER_CHANNEL"))
        assert "/" in PAGES, "Build the site first"

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def open(self, path, *, js=True, blocked=False):
        page = self.browser.new_page(viewport={"width": 375, "height": 800}, java_script_enabled=js)
        self.addCleanup(page.close)
        page.set_default_timeout(4000)
        self.errors = []
        page.on("pageerror", lambda e: self.errors.append(str(e)))
        page.route("**/*", self.route)
        if blocked:
            page.add_init_script("""Object.defineProperty(window,'localStorage',
                {get(){throw new DOMException('denied','SecurityError')}})""")
        page.goto(HOST + path)
        return page

    def route(self, route):
        url = urlparse(route.request.url)
        if not route.request.url.startswith(HOST + "/"):
            return route.abort()
        if url.path == "/api/chat":
            self.sent.append(route.request.post_data)
            return route.fulfill(content_type="text/event-stream", body=self.stream)
        path = ROOT / unquote(url.path).lstrip("/")
        if path.is_dir():
            path /= "index.html"
        if not path.is_file():
            self.errors.append(url.path)
            return route.abort()
        route.fulfill(path=path)

    def test_progressive_home(self):
        for path in ("/", "/ja/"):
            for js, blocked in [(False, False), (True, True)]:
                page = self.open(path, js=js, blocked=blocked)
                expect(page.locator(".hero__main")).to_have_css("opacity", "1")
                if js:
                    page.locator("[data-theme-toggle]").click()
                    expect(page.locator("html")).to_have_attribute("data-theme", "light")
                    self.assertFalse(self.errors)

    def test_theme_and_storage(self):
        page = self.open("/ja/")
        expect(page.locator("[data-theme-toggle]")).to_have_accessible_name("ライトテーマに切り替え")
        page.locator("[data-theme-toggle]").click()
        page.goto(HOST + next(p for p in PAGES if p.startswith("/articles/") and p != "/articles/"))
        expect(page.locator("body")).to_have_css("background-color", "rgb(245, 247, 249)")
        expect(page.locator(".post__body")).to_have_css("color", "rgb(31, 41, 55)")

    def test_mobile(self):
        page = self.open("/")
        for path in PAGES:
            with self.subTest(path=path):
                page.goto(HOST + path)
                if path in ("/kinokomon/", "/ja/kinokomon/"):
                    expect(page.locator(".fd.is-ready")).to_be_visible()
                self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"), 375)
        self.assertFalse(self.errors)

    def test_metadata(self):
        page = self.open("/")
        descriptions = set()
        urls = {e.text for e in ElementTree.parse(ROOT / "sitemap.xml").findall("./{*}url/{*}loc")}
        for path in PAGES:
            page.goto(HOST + path)
            desc = page.locator('meta[name="description"]').get_attribute("content")
            self.assertTrue(desc and desc not in descriptions, path)
            descriptions.add(desc)
            canonical = page.locator('link[rel="canonical"]').get_attribute("href")
            if "linkedin.com" not in canonical:
                self.assertIn(canonical, urls)
                expect(page.locator('meta[property="og:description"]')).to_have_attribute("content", desc)
                image = page.locator('meta[property="og:image"]').get_attribute("content")
                self.assertTrue((ROOT / urlparse(image).path.lstrip("/")).is_file())
            for script in page.locator('script[type="application/ld+json"]').all():
                json.loads(script.text_content())
        self.assertFalse((ROOT / "kinokomon/dashboard").exists())

    def test_map_overview_and_tile_fallback(self):
        page = self.open("/kinokomon/")
        expect(page.locator(".fd-city").first).to_be_visible()
        self.assertFalse(page.locator(".leaflet-tile").count())
        page.locator(".leaflet-control-zoom-in").click()
        page.locator(".fd-fit").click()
        expect(page.locator(".fd-city").first).to_be_visible()
        # External GSI requests are blocked by this test's local-only route.
        page.locator("#fd-search-input").fill("Tokyo")
        expect(page.locator("#fd-search-results")).to_contain_text("東京")
        page.locator("#fd-search-input").press("Enter")
        expect(page.locator("#fd-area-retry")).to_be_visible()
        expect(page.locator("#fd-area-back")).to_be_visible()
        expect(page.locator("#fd-map > svg")).to_be_visible()

    def test_dashboard_assets_share_release(self):
        page = self.open("/kinokomon/")
        expect(page.locator(".fd-city").first).to_be_visible()
        urls = page.evaluate(r"""performance.getEntriesByType("resource")
            .map(r => r.name).filter(url => /\/assets\/(js|css)\/fungi/.test(url))""")
        files = {urlparse(url).path.split("/")[-1]: urlparse(url).query for url in urls}
        version = files["fungi-dashboard.css"]
        self.assertTrue(version.startswith("v="))
        for name in ("fungi-dashboard.js", "display.js", "search.js", "map.js", "fungi-field-map.js"):
            self.assertEqual(files[name], version, name)
        self.assertTrue(all(urlparse(url).query == version for url in urls), urls)

    def test_city_map(self):
        page = self.open("/kinokomon/")
        page.route("https://cyberjapandata.gsi.go.jp/**", lambda route: route.fulfill(
            content_type="image/svg+xml", body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'))
        search = page.locator("#fd-search-input")
        search.fill("Tokyo")
        expect(page.locator("#fd-search-results")).to_contain_text("東京")
        search.press("Enter")
        tile = page.locator(".leaflet-tile-loaded").first
        expect(tile).to_be_visible()
        expect(page.locator(".fd-city", has_text="Tokyo")).to_be_visible(timeout=1500)
        self.assertAlmostEqual(tile.bounding_box()["width"], 256, delta=1)
        page.keyboard.press("Escape")
        expect(page.locator(".leaflet-tile")).to_have_count(0)
        expect(page.locator("#fd-area-back")).to_be_hidden()

    def test_search_popup_keeps_map_in_place(self):
        page = self.open("/kinokomon/")
        expect(page.locator(".fd-city").first).to_be_visible()
        search = page.locator("#fd-search-input")
        top = page.locator("#fd-map").bounding_box()["y"]
        search.fill("Tokyo")
        expect(page.locator("#fd-search-results")).to_contain_text("東京")
        self.assertAlmostEqual(page.locator("#fd-map").bounding_box()["y"], top, delta=2)
        search.press("Tab")
        expect(page.locator("#fd-search-results")).to_be_hidden()
        expect(page.locator("#fd-protection")).to_be_visible()

    def test_field_workspace(self):
        for path in ("/kinokomon/", "/ja/kinokomon/"):
            page = self.open(path)
            expect(page.locator("#fd-map-street")).to_be_visible()
            self.assertLess(page.locator("#fd-map").bounding_box()["y"], 470)
            self.assertFalse(page.locator("#fd-legend-all").evaluate(
                "el => el.getBoundingClientRect().top < document.querySelector('#fd-map').getBoundingClientRect().bottom - 1"))
            page.locator("#fd-search-input").fill("Tokyo")
            expect(page.locator("#fd-search-results")).to_contain_text("東京")
            page.locator("#fd-search-input").fill("Lentinula edodes")
            expect(page.locator("#fd-search-results")).to_contain_text("Lentinula edodes")
            page.locator("#fd-search-input").press("Enter")
            expect(page.locator("#fd-name-title")).to_be_focused()
            self.assertTrue(page.locator("#fd-view-map").evaluate(
                "e => document.elementFromPoint(e.getBoundingClientRect().x + 4, e.getBoundingClientRect().y + 5) === e"))
            self.assertTrue(page.locator("[data-lang-switch]").get_attribute("href").endswith("#" + page.url.split("#")[1]))

    def test_disjoint_areas_and_responsive_filters(self):
        page = self.open("/kinokomon/#area-g-okinawa-prefecture")
        expect(page.locator("#fd-area-count")).not_to_be_empty()
        page.evaluate("location.hash = 'area-okinawa-honto'")
        expect(page.locator("#fd-area-title")).to_have_text("Okinawa Island")
        expect(page.locator("#fd-area-count")).not_to_be_empty()
        page.locator("#fd-month-select").select_option("10")
        page.locator("#fd-mapspecies summary").click()
        # A parent and a member must produce the same ranking as the parent alone.
        both = page.locator("#fd-mapsp-list").inner_text()
        self.assertTrue(both)
        page.set_viewport_size({"width": 1280, "height": 850})
        expect(page.locator('[data-fd-month="10"]')).to_have_attribute("aria-pressed", "true")
        page.goto(HOST + "/kinokomon/#area-g-okinawa-prefecture")
        page.reload()
        expect(page.locator("#fd-area-count")).not_to_be_empty()
        page.locator('[data-fd-month="10"]').click()
        page.locator("#fd-mapspecies summary").click()
        self.assertEqual(both, page.locator("#fd-mapsp-list").inner_text())

    def test_area_reset(self):
        for base in ("/kinokomon/", "/ja/kinokomon/"):
            page = self.open(base + "#area-t5339")
            expect(page.locator("#fd-area-count")).not_to_be_empty()
            initial = page.locator("#fd-area-meta").inner_text()
            for control, value in (("#fd-month-select", "10"), ("#fd-kind-select", "m")):
                page.locator(control).select_option(value)
                expect(page.locator("#fd-area-meta")).not_to_have_text(initial)
                page.locator('[data-fd-clear="*"]').click()
                expect(page.locator("#fd-area-meta")).to_have_text(initial)
            expect(page.locator("#fd-month-values")).not_to_be_empty()

    def test_search_composition(self):
        page = self.open("/ja/kinokomon/")
        box = page.locator("#fd-search-input")
        box.fill("シイタケ")
        expect(page.locator("#fd-search-results")).to_contain_text("Lentinula edodes")
        box.dispatch_event("keydown", {"key": "Enter", "isComposing": True})
        expect(box).to_have_value("シイタケ")
        box.press("Enter")
        self.assertIn("#species-", page.url)

    def test_chat(self):
        page = self.open("/ja/chat/", blocked=True)
        self.sent = []
        self.stream = 'data: {"text":"途中"}\n\ndata: {"error":"incomplete"}\n\n'
        box = page.locator("textarea")
        expect(page.locator(".chat-starter-btn")).to_have_count(9)
        expect(page.locator(".chat-header")).to_contain_text("最初から")
        box.fill("こんにちは")
        box.dispatch_event("keydown", {"key": "Enter", "isComposing": True})
        expect(box).to_have_value("こんにちは")
        self.assertFalse(self.sent)
        box.press("Enter")
        retry = page.locator(".chat-error-retry")
        expect(retry).to_have_text("再試行")
        self.stream = 'data: {"text":"回答"}\n\ndata: {"done":true}\n\n'
        retry.click()
        expect(page.locator(".chat-msg--assistant")).to_have_text("回答")
        self.assertEqual(self.sent[0], self.sent[1])
        page.locator(".chat-clear-btn").click()
        expect(page.locator(".chat-starter-btn")).to_have_count(9)
        self.assertFalse(self.errors)

    def test_chat_contrast(self):
        page = self.open("/chat/")
        self.sent = []
        self.stream = 'data: {"text":"Hello"}\n\ndata: {"done":true}\n\n'
        page.locator(".chat-starter-btn").first.click()
        expect(page.locator(".chat-msg--assistant")).to_have_text("Hello")
        for theme in ("dark", "light"):
            expect(page.locator("html")).to_have_attribute("data-theme", theme)
            for selector in (".chat-msg--user .chat-bubble", ".chat-send-btn"):
                ratio = page.locator(selector).evaluate("""el => {
                    function luminance(rgb) {
                        return rgb.match(/[0-9]+/g).map(Number).reduce((sum, c, i) => {
                            c /= 255;
                            const linear = c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
                            return sum + linear * [.2126, .7152, .0722][i];
                        }, 0);
                    }
                    const style = getComputedStyle(el);
                    const fg = luminance(style.color), bg = luminance(style.backgroundColor);
                    return (Math.max(fg,bg) + .05) / (Math.min(fg,bg) + .05);
                }""")
                self.assertGreaterEqual(ratio, 4.5, (theme, selector))
            page.locator("[data-theme-toggle]").click()

    def test_agent_and_avatar(self):
        page = self.open("/about/")
        expect(page.locator(".about-section__avatar-img")).to_have_attribute("alt", "David Klan")
        for path in ("/kinokomon/agent/", "/ja/kinokomon/agent/"):
            page.goto(HOST + path)
            expect(page.locator(".kinokomon-section")).to_be_visible()
            self.assertTrue(page.locator(".kinokomon-section__avatar-img").evaluate(
                "img => img.naturalWidth > 0 && !!img.alt"))

    def test_resume(self):
        page = self.open("/about/")
        with page.expect_download() as download:
            page.locator("[data-about-download]").click()
        self.assertEqual(download.value.suggested_filename, "david-klan-resume.md")


if __name__ == "__main__":
    unittest.main()
