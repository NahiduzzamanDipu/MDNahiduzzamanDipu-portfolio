import json
from types import SimpleNamespace
from unittest import mock

from django.core import mail
from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse

from . import assistant, profile
from .assistant import knowledge, llm
from .assistant.retrieval import Index, tokenize
from .models import (AdminSecurity, BlogPost, ContactMessage, MediaAsset, PortfolioSection,
                     Project, SiteSettings, SkillGroup)


def ask(client, message, **extra):
    return client.post(reverse("portfolio:ask"), {"message": message}, content_type="application/json", **extra)


class Base(TestCase):
    def setUp(self):
        cache.clear()  # rate limits and the knowledge-base cache live here


# --------------------------------------------------------------------------- #
# Pages
# --------------------------------------------------------------------------- #

class PageTests(Base):
    def test_home_renders_real_projects(self):
        r = self.client.get(reverse("portfolio:home"))
        self.assertEqual(r.status_code, 200)
        for text in ("PothPradarshak", "CitizenCare", "POS System", "Skills, with the", "0.419",
                     "Building practical software with", "Python/Django Developer Intern", "O&#x27;dell Tech Ltd.",
                     "16 August 2026", "19 September 2026", "Junior Python Developer", "Junior Django Developer",
                     "Junior Machine Learning Engineer", "Open to junior developer opportunities"):
            self.assertContains(r, text)
        self.assertNotContains(r, "replace me")

    def test_github_star_shelf_and_repo_reader_render(self):
        home = self.client.get(reverse("portfolio:home"))
        self.assertContains(home, 'data-github-stars')
        self.assertContains(home, "Projects I’ve")
        page = self.client.get(reverse("portfolio:github"))
        self.assertEqual(page.status_code, 200)
        self.assertContains(page, 'data-github-page')
        self.assertContains(page, 'data-gh-readme')
        self.assertContains(page, 'data-gh-search')
        self.assertContains(page, 'data-gh-language')


    def test_home_has_seo_metadata(self):
        r = self.client.get(reverse("portfolio:home"))
        self.assertContains(r, '<link rel="canonical"')
        self.assertContains(r, 'property="og:title"')
        self.assertContains(r, "application/ld+json")
        data = json.loads(r.context["json_ld"])
        person = data["@graph"][0]
        self.assertEqual(person["@type"], "Person")
        self.assertIn("https://github.com/NahiduzzamanDipu", person["sameAs"])

    def test_every_project_has_a_case_study_page(self):
        for p in Project.objects.filter(published=True):
            r = self.client.get(p.get_absolute_url())
            self.assertEqual(r.status_code, 200, p.slug)
            self.assertContains(r, p.name)

    def test_case_study_shows_measured_results_and_limits(self):
        r = self.client.get(reverse("portfolio:project", args=["pothpradarshak"]))
        for text in ("Architecture", "Implementation", "Challenges", "Limitations", "0.837", "street_obstacle",
                     "github.com/NahiduzzamanDipu/PothPradarshak"):
            self.assertContains(r, text)

    def test_case_study_omits_empty_sections(self):
        r = self.client.get(reverse("portfolio:project", args=["jersportss"]))
        self.assertNotContains(r, 'id="challenges"')
        self.assertContains(r, 'id="overview"')

    def test_old_thesis_url_redirects(self):
        r = self.client.get("/work/thesis-vision/")
        self.assertEqual(r.status_code, 301)
        self.assertEqual(r["Location"], "/work/pothpradarshak/")

    def test_404(self):
        self.assertEqual(self.client.get("/work/does-not-exist/").status_code, 404)

    def test_robots_and_sitemap(self):
        self.assertContains(self.client.get("/robots.txt"), "Sitemap:")
        r = self.client.get("/sitemap.xml")
        self.assertEqual(r.status_code, 200)
        self.assertContains(r, "/work/pothpradarshak/")
        self.assertContains(r, "/github/")

    def test_no_skill_percentages(self):
        r = self.client.get(reverse("portfolio:home"))
        self.assertNotRegex(r.content.decode(), r"\d{2,3}\s?%\s*</")


# --------------------------------------------------------------------------- #
# Content integrity — the numbers on the site must match the source
# --------------------------------------------------------------------------- #

class ContentTests(Base):
    def test_thesis_metrics_match_per_class_table(self):
        p = Project.objects.get(slug="pothpradarshak")
        rows = {r[0]: r for r in p.results_table["rows"]}
        self.assertEqual(rows["person"][3], 0.837)
        self.assertEqual(rows["parked_vehicle"][5], 1360)
        self.assertTrue(any(r["thin"] for r in p.results_rows))  # tiny samples are flagged, not shown as solid results

    def test_current_status_facts(self):
        from .models import Certification, Education
        degree = Education.objects.get(institution__startswith="Green University")
        self.assertFalse(degree.ongoing)
        self.assertFalse(Certification.objects.get(title="Machine Learning and Deep Learning").ongoing)
        self.assertFalse(Certification.objects.filter(title="Python Machine Learning").exists())
        jersportss = Project.objects.get(slug="jersportss")
        self.assertNotEqual(jersportss.status, "live")
        self.assertFalse(jersportss.links.filter(label="View site").exists())
        home = self.client.get(reverse("portfolio:home")).content.decode()
        self.assertNotIn("final year", home.lower())
        self.assertNotIn("final-year", home.lower())

    def test_projects_are_labelled_by_kind(self):
        kinds = dict(Project.objects.values_list("slug", "kind"))
        self.assertEqual(kinds["pothpradarshak"], "thesis")
        self.assertEqual(kinds["pos-odelltech"], "internship")

    def test_skill_evidence_links_to_real_projects(self):
        projects = list(Project.objects.filter(published=True))
        yolo = SkillGroup.objects.get(slug="ml").skills.get(name="YOLO object detection")
        used = {p.slug for p in knowledge.skill_evidence(yolo, projects)}
        self.assertEqual(used, {"pothpradarshak", "citizencare"})

    def test_profile_links_are_the_supplied_ones(self):
        hrefs = {s["id"]: s["href"] for s in profile.SOCIALS}
        self.assertEqual(hrefs["linkedin"], "https://linkedin.com/in/mdnahiduzzamandipu/")
        self.assertEqual(hrefs["kaggle"], "https://kaggle.com/nahiduzzamandipu")


# --------------------------------------------------------------------------- #
# Photos and name-search SEO
# --------------------------------------------------------------------------- #

FAKE_PHOTOS = [
    {"path": "img/photos/md-nahiduzzaman-dipu-graduation.jpg", "file": "md-nahiduzzaman-dipu-graduation.jpg",
     "caption": "Graduation", "alt": "MD Nahiduzzaman Dipu — Graduation", "title": "MD Nahiduzzaman Dipu — Graduation"},
]


class PhotoSeoTests(Base):
    def test_name_is_in_title_h1_and_description(self):
        html = self.client.get(reverse("portfolio:home")).content.decode()
        self.assertRegex(html, r"<title>MD Nahiduzzaman Dipu")
        self.assertRegex(html, r'(?s)<h1[^>]*>.*?MD Nahiduzzaman Dipu.*?</h1>')
        self.assertIn('name="description" content="MD Nahiduzzaman Dipu', html)

    def test_homepage_metadata_matches_early_career_positioning(self):
        html = self.client.get(reverse("portfolio:home")).content.decode()
        self.assertIn("Python &amp; Django Web Developer", html)
        self.assertIn("computer-vision projects", html)
        self.assertIn("freelance work", html)
        self.assertIn("early-career software developer", html)

    def test_profile_page_structured_data(self):
        graph = json.loads(self.client.get(reverse("portfolio:home")).context["json_ld"])["@graph"]
        types = {node["@type"] for node in graph}
        self.assertTrue({"Person", "WebSite", "ProfilePage"} <= types)
        person = graph[0]
        self.assertIn("Nahiduzzaman Dipu", person["alternateName"])
        for url in ("https://github.com/NahiduzzamanDipu", "https://linkedin.com/in/mdnahiduzzamandipu/",
                    "https://kaggle.com/nahiduzzamandipu"):
            self.assertIn(url, person["sameAs"])

    def test_gallery_is_off_by_default(self):
        # You asked for photos not to be displayed: no gallery page, nothing in the sitemaps.
        self.assertEqual(self.client.get("/photos/").status_code, 404)
        self.assertNotContains(self.client.get("/sitemap.xml"), "/photos/")
        self.assertNotContains(self.client.get(reverse("portfolio:home")), 'href="/photos/"')

    @override_settings(SITE_URL="https://mdnahiduzzaman-dipu.pages.dev")  # independent of the local .env
    def test_person_structured_data_uses_the_real_profile_photo(self):
        person = json.loads(self.client.get(reverse("portfolio:home")).context["json_ld"])["@graph"][0]
        self.assertTrue(person["image"].startswith("https://mdnahiduzzaman-dipu.pages.dev/media/file/"))

    def test_profile_photo_is_visible_in_header_and_discoverable(self):
        r = self.client.get(reverse("portfolio:home"))
        html = r.content.decode()
        person = json.loads(r.context["json_ld"])["@graph"][0]
        self.assertIn('class="mark__photo" src="/media/file/', html)
        self.assertIn(person["image"], self.client.get("/image-sitemap.xml").content.decode())

    def test_gallery_when_turned_on_shows_visible_images_with_name_in_alt(self):
        with mock.patch.object(profile, "PHOTO_GALLERY_PUBLIC", True), \
                mock.patch("portfolio.photos.list_photos", return_value=FAKE_PHOTOS):
            r = self.client.get(reverse("portfolio:photos"))
            self.assertContains(r, 'alt="MD Nahiduzzaman Dipu — Graduation"')
            self.assertContains(r, "ImageGallery")
            self.assertNotContains(r, "noindex")
            self.assertContains(self.client.get("/sitemap.xml"), "/photos/")
            sitemap = self.client.get("/image-sitemap.xml").content.decode()
            self.assertIn("md-nahiduzzaman-dipu-graduation.jpg", sitemap)

    def test_captions_fall_back_to_file_names(self):
        import tempfile
        from pathlib import Path
        from . import photos
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / "static" / "img" / "photos"
            folder.mkdir(parents=True)
            (folder / "md-nahiduzzaman-dipu-graduation-day.jpg").write_bytes(b"x")
            (folder / "notes.txt").write_text("ignored")
            with override_settings(BASE_DIR=Path(tmp)):
                found = photos.list_photos()
        self.assertEqual(len(found), 1)
        self.assertEqual(found[0]["caption"], "Graduation day")
        self.assertIn("MD Nahiduzzaman Dipu", found[0]["alt"])


# --------------------------------------------------------------------------- #
# Contact form
# --------------------------------------------------------------------------- #

VALID_CONTACT = {
    "name": "Ada Lovelace", "email": "ada@example.com", "subject": "Junior Django role",
    "opportunity": "job", "company": "Analytical Engines Ltd", "elapsed": "8000",
    "message": "Hello Dipu — we have an opening for a junior Django developer.",
}


@override_settings(DEBUG=True, EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
class ContactTests(Base):
    def post(self, **changes):
        return self.client.post(reverse("portfolio:contact"), {**VALID_CONTACT, **changes}, HTTP_ACCEPT="application/json")

    def test_contact_saves_and_emails(self):
        r = self.post()
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json()["ok"])
        msg = ContactMessage.objects.get()
        self.assertEqual((msg.subject, msg.opportunity, msg.company), ("Junior Django role", "job", "Analytical Engines Ltd"))
        self.assertEqual(len(mail.outbox), 1)
        email = mail.outbox[0]
        self.assertEqual(email.to, ["mdnahiduzzamandipu@gmail.com"])
        self.assertEqual(email.reply_to, ["ada@example.com"])
        self.assertEqual(email.subject, "[Portfolio] Job Opportunity: Junior Django role")
        self.assertIn("Company: Analytical Engines Ltd", email.body)

    def test_json_contact_endpoint_used_by_cloudflare_proxy(self):
        payload = {
            "name": "A recruiter", "email": "recruiter@example.com", "subject": "Python role",
            "opportunity": "job", "company": "Example Ltd", "message": "Please contact me about this junior role.",
            "website": "", "elapsed": 5000,
        }
        response = self.client.post("/api/contact", data=json.dumps(payload),
                                    content_type="application/json", HTTP_ACCEPT="application/json")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["ok"])
        self.assertTrue(ContactMessage.objects.get().emailed)

    def test_company_is_optional(self):
        self.assertEqual(self.post(company="").status_code, 200)

    def test_contact_honeypot_drops_bots(self):
        r = self.post(website="http://spam.example")
        self.assertTrue(r.json()["ok"])  # bots are told it worked …
        self.assertEqual(ContactMessage.objects.count(), 0)  # … but nothing is kept or sent
        self.assertEqual(len(mail.outbox), 0)

    def test_too_fast_submissions_are_dropped(self):
        self.post(elapsed="400")
        self.assertEqual(ContactMessage.objects.count(), 0)

    def test_contact_validation(self):
        r = self.post(name="", email="nope", message="hi", subject="", opportunity="lottery")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(set(r.json()["errors"]), {"name", "email", "message", "subject", "opportunity"})

    def test_header_injection_is_flattened(self):
        self.post(subject="Hello\r\nBcc: victim@example.com")
        self.assertEqual(mail.outbox[0].subject, "[Portfolio] Job Opportunity: Hello Bcc: victim@example.com")

    def test_rate_limit(self):
        for _ in range(5):
            self.post()
        self.assertEqual(self.post().status_code, 429)

    def test_contact_requires_post(self):
        self.assertEqual(self.client.get(reverse("portfolio:contact")).status_code, 405)

    def test_form_has_the_required_fields(self):
        html = self.client.get(reverse("portfolio:home")).content.decode()
        for field in ('name="name"', 'name="email"', 'name="subject"', 'name="message"', 'name="opportunity"',
                      'name="company"', 'name="website"', 'for="f-opportunity"'):
            self.assertIn(field, html)
        for option in ("Job Opportunity", "Internship", "Freelance Project", "Technical Collaboration", "General Inquiry"):
            self.assertIn(option, html)
        self.assertIn('href="mailto:mdnahiduzzamandipu@gmail.com"', html)


# --------------------------------------------------------------------------- #
# Assistant: retrieval
# --------------------------------------------------------------------------- #

class RetrievalTests(Base):
    def setUp(self):
        super().setUp()
        self.index = Index(knowledge.get_chunks())

    def top(self, q):
        hits = self.index.search(q)
        return hits[0].chunk.id if hits else None

    def test_knowledge_base_is_built_from_content(self):
        ids = {c.id for c in self.index.chunks}
        for needed in ("identity", "contact", "hiring-case", "skills-ml", "skills-backend", "pothpradarshak-results",
                       "citizencare-architecture", "pos-odelltech-implementation", "education"):
            self.assertIn(needed, ids)

    def test_chunks_speak_in_third_person(self):
        for c in self.index.chunks:
            self.assertNotRegex(c.text, r"\b(I|my|I'm|I've)\b", c.id)

    def test_expected_chunk_ranks_first(self):
        cases = {
            "How can I contact him?": "contact",
            "What is his experience with PyTorch and TensorFlow?": "skills-ml",
            "Why should we consider him for an ML Engineer role?": "hiring-case",
            "What were the results of the thesis?": "pothpradarshak-results",
            "citizencare limitations": "citizencare-limitations",
            "Tell me about the POS system": "pos-odelltech-overview",
            "What is his education?": "education",
            "Does he have professional experience?": "experience-level",
        }
        for q, expected in cases.items():
            self.assertEqual(self.top(q), expected, q)

    def test_unrelated_questions_have_no_coverage(self):
        self.assertEqual(self.index.coverage("What is his favourite pizza topping?"), 0)
        self.assertEqual(tokenize("Tell me about Nahiduzzaman Dipu"), [])

    def test_placeholders_never_enter_the_knowledge_base(self):
        Project.objects.create(slug="fake", title="Secret Placeholder Thing", category="ai-ml",
                               tagline="x", description="Placeholder text", placeholder=True)
        ids = {c.id for c in knowledge.get_chunks()}  # the save signal cleared the cache
        self.assertFalse(any(i.startswith("fake-") for i in ids))


# --------------------------------------------------------------------------- #
# Assistant: answers without an API key (local mode)
# --------------------------------------------------------------------------- #

@override_settings(ANTHROPIC_API_KEY="")
class LocalAssistantTests(Base):
    def test_answers_from_content_in_third_person(self):
        data = ask(self.client, "What is his thesis about?").json()
        self.assertEqual(data["mode"], "local")
        self.assertIn("visually impaired", data["answer"].lower())
        self.assertNotRegex(data["answer"], r"\b(I|my)\b")
        self.assertTrue(any("/work/pothpradarshak/" in s["url"] for s in data["sources"]))

    def test_who_is_he(self):
        data = ask(self.client, "Tell me about Nahiduzzaman Dipu").json()
        self.assertIn("Green University", data["answer"])

    def test_refuses_unknown_honestly(self):
        data = ask(self.client, "What is his favourite pizza topping?").json()
        self.assertIn("don't have anything", data["answer"])
        self.assertEqual(data["sources"], [])

    def test_does_not_claim_employment(self):
        data = ask(self.client, "Does he have professional experience?").json()
        self.assertIn("not held a full-time industry job", data["answer"])
        self.assertIn("Python/Django Developer Intern at O'dell Tech Ltd.", data["answer"])
        self.assertIn("16 August to 19 September 2026", data["answer"])

    def test_follow_up_uses_conversation_context(self):
        ask(self.client, "Explain the CitizenCare project")
        data = ask(self.client, "What are its limitations?").json()
        self.assertIn("CitizenCare", data["answer"])
        self.assertIn("gun class", data["answer"])

    def test_new_topic_does_not_inherit_the_previous_one(self):
        ask(self.client, "Does he have internship experience?")
        data = ask(self.client, "What is his education?").json()
        self.assertIn("B.Sc. in Computer Science", data["answer"])

    def test_generic_facet_question_defaults_to_flagship(self):
        data = ask(self.client, "What were the results?").json()
        self.assertIn("PothPradarshak", data["answer"])

    def test_technical_question_gets_architecture(self):
        data = ask(self.client, "Can you explain one of his projects technically?").json()
        self.assertIn("architecture", data["answer"].lower())

    def test_suggestions_and_resume_action(self):
        data = ask(self.client, "Can I see his resume?").json()
        self.assertTrue(any(a["href"] == "/resume.pdf" for a in data["actions"]))
        self.assertTrue(ask(self.client, "What technologies does he use?").json()["suggestions"])

    def test_reset_clears_history(self):
        ask(self.client, "Explain the CitizenCare project")
        self.assertTrue(self.client.session["assistant"]["history"])
        self.client.post(reverse("portfolio:ask_reset"))
        self.assertNotIn("assistant", self.client.session)

    def test_history_is_bounded(self):
        for i in range(6):
            ask(self.client, f"Tell me about the POS system {i}")
        self.assertLessEqual(len(self.client.session["assistant"]["history"]), assistant.HISTORY_MESSAGES)

    def test_status_reports_no_llm(self):
        self.assertFalse(assistant.status()["live"])
        with override_settings(ASSISTANT_ENABLED=True):
            self.assertContains(self.client.get(reverse("portfolio:home")), "Retrieval mode")

    def test_assistant_is_hidden_unless_enabled(self):
        html = self.client.get(reverse("portfolio:home")).content.decode()
        self.assertNotIn("data-ask-open", html)
        self.assertNotIn("Retrieval mode", html)


# --------------------------------------------------------------------------- #
# Assistant: endpoint hardening
# --------------------------------------------------------------------------- #

@override_settings(ANTHROPIC_API_KEY="")
class EndpointTests(Base):
    def test_rejects_get(self):
        self.assertEqual(self.client.get(reverse("portfolio:ask")).status_code, 405)

    def test_rejects_bad_input(self):
        url = reverse("portfolio:ask")
        self.assertEqual(self.client.post(url, "{not json", content_type="application/json").status_code, 400)
        self.assertEqual(self.client.post(url, {"message": ""}, content_type="application/json").status_code, 400)
        self.assertEqual(self.client.post(url, {"message": ["a"]}, content_type="application/json").status_code, 400)
        self.assertEqual(self.client.post(url, [1, 2], content_type="application/json").status_code, 400)
        self.assertEqual(ask(self.client, "x" * 5000).status_code, 413)

    def test_input_is_cleaned(self):
        self.assertEqual(assistant.clean("  hi\x00there\x07 "), "hi there")
        self.assertEqual(len(assistant.clean("y" * 900)), assistant.MAX_QUESTION_CHARS)
        self.assertEqual(assistant.clean(None), "")

    @override_settings(ASSISTANT_RATE_LIMIT=3)
    def test_rate_limit(self):
        codes = [ask(self.client, "How can I contact him?").status_code for _ in range(5)]
        self.assertEqual(codes[:3], [200, 200, 200])
        self.assertEqual(codes[-1], 429)

    def test_csrf_is_enforced(self):
        from django.test import Client
        strict = Client(enforce_csrf_checks=True)
        self.assertEqual(ask(strict, "How can I contact him?").status_code, 403)

    def test_api_key_never_reaches_the_page(self):
        with override_settings(ANTHROPIC_API_KEY="sk-ant-test-secret-value"):
            body = self.client.get(reverse("portfolio:home")).content.decode()
        self.assertNotIn("sk-ant-test-secret-value", body)


# --------------------------------------------------------------------------- #
# Assistant: LLM mode (the Anthropic client is mocked — no network, no cost)
# --------------------------------------------------------------------------- #

def fake_response(text="He built **PothPradarshak**.", stop_reason="end_turn"):
    return SimpleNamespace(
        content=[SimpleNamespace(type="thinking", thinking=""), SimpleNamespace(type="text", text=text)],
        stop_reason=stop_reason, model="claude-opus-5-5",
        usage=SimpleNamespace(input_tokens=900, output_tokens=60, cache_read_input_tokens=0),
    )


@override_settings(ANTHROPIC_API_KEY="sk-ant-test", ASSISTANT_MODEL="claude-opus-5-5", ASSISTANT_DAILY_LIMIT=300)
class LLMAssistantTests(Base):
    def setUp(self):
        super().setUp()
        self.client_mock = mock.MagicMock()
        self.client_mock.beta.messages.create.return_value = fake_response()
        patcher = mock.patch.object(llm, "_get_client", return_value=self.client_mock)
        patcher.start()
        self.addCleanup(patcher.stop)

    def call_kwargs(self):
        return self.client_mock.beta.messages.create.call_args.kwargs

    def test_uses_the_model_with_retrieved_context(self):
        data = ask(self.client, "Explain the PothPradarshak project").json()
        self.assertEqual(data["mode"], "llm")
        self.assertEqual(data["answer"], "He built **PothPradarshak**.")
        kw = self.call_kwargs()
        self.assertEqual(kw["model"], "claude-opus-5-5")
        self.assertLessEqual(kw["max_tokens"], 4000)
        user_turn = kw["messages"][-1]["content"]
        self.assertIn("<context>", user_turn)
        self.assertIn("YOLO11n", user_turn)                      # grounded in the retrieved passages
        self.assertIn("Explain the PothPradarshak project", user_turn)
        system = kw["system"][0]
        self.assertIn("only things you know about him", system["text"])
        self.assertEqual(system["cache_control"], {"type": "ephemeral"})

    def test_sends_conversation_history(self):
        ask(self.client, "Explain the CitizenCare project")
        ask(self.client, "What are its limitations?")
        messages = self.call_kwargs()["messages"]
        self.assertEqual([m["role"] for m in messages], ["user", "assistant", "user"])
        self.assertIn("gun class", messages[-1]["content"])      # follow-up retrieved the right project

    def test_unknown_question_costs_nothing(self):
        data = ask(self.client, "What is his favourite pizza topping?").json()
        self.client_mock.beta.messages.create.assert_not_called()
        self.assertEqual(data["mode"], "local")

    def test_falls_back_when_the_api_fails(self):
        import anthropic
        self.client_mock.beta.messages.create.side_effect = anthropic.APIConnectionError(request=mock.MagicMock())
        data = ask(self.client, "What were the results of the thesis?").json()
        self.assertEqual(data["mode"], "local")
        self.assertIn("0.419", data["answer"])
        self.assertIn("unavailable", data["notice"])

    def test_falls_back_on_refusal(self):
        self.client_mock.beta.messages.create.return_value = fake_response("", "refusal")
        data = ask(self.client, "How can I contact him?").json()
        self.assertEqual(data["mode"], "local")
        self.assertIn(profile.CONTACT["email"], data["answer"])

    @override_settings(ASSISTANT_DAILY_LIMIT=2)
    def test_daily_budget_caps_model_calls(self):
        modes = [ask(self.client, "How can I contact him?").json()["mode"] for _ in range(4)]
        self.assertEqual(modes, ["llm", "llm", "local", "local"])
        self.assertEqual(self.client_mock.beta.messages.create.call_count, 2)

    def test_status_reports_live(self):
        self.assertTrue(assistant.status()["live"])


# --------------------------------------------------------------------------- #
# Redesign: honesty rules, SEO details, CV handling
# --------------------------------------------------------------------------- #

@override_settings(SITE_URL="https://example.pages.dev")
class RedesignTests(Base):
    def home(self):
        return self.client.get(reverse("portfolio:home")).content.decode()

    def test_seo_urls_come_from_site_url(self):
        html = self.home()
        self.assertIn('<link rel="canonical" href="https://example.pages.dev/">', html)
        self.assertIn('property="og:url" content="https://example.pages.dev/"', html)
        self.assertRegex(html, r'property="og:image" content="https://example\.pages\.dev/media/file/\d+/"')
        self.assertIn("Sitemap: https://example.pages.dev/sitemap.xml", self.client.get("/robots.txt").content.decode())
        self.assertIn("<loc>https://example.pages.dev/work/citizencare/</loc>", self.client.get("/sitemap.xml").content.decode())
        self.assertNotIn("nahiduzzaman.info", html)

    @override_settings(GOOGLE_SITE_VERIFICATION="google-token", BING_SITE_VERIFICATION="bing-token")
    def test_search_console_verification_uses_environment_fallback(self):
        html = self.home()
        self.assertIn('name="google-site-verification" content="google-token"', html)
        self.assertIn('name="msvalidate.01" content="bing-token"', html)

    def test_person_data_is_accurate(self):
        person = json.loads(self.client.get(reverse("portfolio:home")).context["json_ld"])["@graph"][0]
        self.assertEqual(person["url"], "https://example.pages.dev/")
        self.assertEqual(person["email"], "mailto:mdnahiduzzamandipu@gmail.com")
        self.assertEqual(sorted(person["sameAs"]), sorted([
            "https://github.com/NahiduzzamanDipu", "https://linkedin.com/in/mdnahiduzzamandipu/",
            "https://kaggle.com/nahiduzzamandipu"]))
        self.assertNotIn("Senior", json.dumps(person))

    def test_no_unsupported_claims(self):
        html = self.home().lower()
        for phrase in ("senior", "years of experience", "testimonial", "award", "%</", "phone"):
            self.assertNotIn(phrase, html, phrase)
        self.assertNotIn("+8801717525858", html)

    def test_cv_button_downloads_the_supplied_resume(self):
        html = self.home()
        self.assertIn("Download CV", html)
        response = self.client.get("/resume.pdf")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/pdf")
        self.assertIn("MD-Nahiduzzaman-Dipu-CV.pdf", response["Content-Disposition"])

    def test_case_study_uses_real_screenshots(self):
        r = self.client.get(reverse("portfolio:project", args=["citizencare"]))
        html = r.content.decode()
        self.assertIn('alt="CitizenCare police view listing incident reports', html)
        self.assertRegex(html, r'srcset="[^"]*landing-800\.webp 800w, [^"]*landing-1600\.webp 1600w"')
        self.assertIn('width="3360" height="1890"', html)
        # gallery[0] is the project cover (project_catalog_2027); the screenshots follow it.
        self.assertRegex(html, r'property="og:image" content="https://example\.pages\.dev/static/img/projects/citizencare/cover-1600')
        data = json.loads(r.context["json_ld"])["@graph"][1]
        self.assertEqual(data["@type"], "SoftwareSourceCode")
        self.assertEqual(data["codeRepository"], "https://github.com/NahiduzzamanDipu/CitizenCare")

    def test_image_sitemap_lists_visible_screenshots(self):
        xml = self.client.get("/image-sitemap.xml").content.decode()
        self.assertIn("<loc>https://example.pages.dev/work/pos-odelltech/</loc>", xml)
        self.assertIn("pos-odelltech/new-sale-1080", xml)

    def test_image_sitemap_excludes_noindex_projects_and_the_retired_vision_lab(self):
        Project.objects.filter(slug="citizencare").update(noindex=True)
        xml = self.client.get("/image-sitemap.xml").content.decode()
        self.assertNotIn("/static/img/vision/", xml)
        self.assertNotIn("/work/citizencare/", xml)
        self.assertNotIn("citizencare/landing-1600", xml)

    def test_pos_project_does_not_claim_sole_authorship_or_a_public_demo(self):
        html = self.client.get(reverse("portfolio:project", args=["pos-odelltech"])).content.decode()
        self.assertIn("Python/Django Developer Intern at O&#x27;dell Tech Ltd.", html)
        self.assertIn("(staff login)", html)
        self.assertNotIn("I built", html)

    def test_section_anchors_used_by_the_nav_exist(self):
        html = self.home()
        for s in profile.SECTIONS:
            self.assertIn(f'id="{s["id"]}"', html, s["id"])
        self.assertIn('id="opportunities"', html)


class BuildSiteTests(Base):
    def test_static_build(self):
        import tempfile
        from io import StringIO
        from pathlib import Path

        from django.conf import settings
        from django.core.management import call_command

        with tempfile.TemporaryDirectory(dir=settings.BASE_DIR) as tmp:
            out = Path(tmp) / "dist"
            call_command("build_site", out=str(out), site_url="https://example.pages.dev", stdout=StringIO())
            index = (out / "index.html").read_text(encoding="utf-8")
            self.assertIn('action="/api/contact"', index)
            self.assertNotIn("csrfmiddlewaretoken", index)
            self.assertNotIn("data-ask-open", index)
            self.assertIn('<link rel="canonical" href="https://example.pages.dev/">', index)
            social_cards = list((out / "static" / "images" / "profile").glob("md-nahiduzzaman-dipu-social.*"))
            self.assertEqual(len(social_cards), 1)
            self.assertIn(social_cards[0].name, index)
            self.assertIn('property="og:image:width" content="1200"', index)
            self.assertIn('property="og:image:height" content="630"', index)
            for rel in ("work/pothpradarshak/index.html", "work/pos-odelltech/index.html", "404.html",
                        "robots.txt", "sitemap.xml", "image-sitemap.xml", "_headers", "_redirects"):
                self.assertTrue((out / rel).is_file(), rel)
            headers = (out / "_headers").read_text(encoding="utf-8")
            self.assertIn("Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-", headers)
            self.assertNotIn("unsafe-inline' https://www.google", headers)
            self.assertIn("/work/thesis-vision/ /work/pothpradarshak/ 301", (out / "_redirects").read_text(encoding="utf-8"))
            self.assertIn("noindex", (out / "404.html").read_text(encoding="utf-8"))
            self.assertFalse(list(out.rglob("*resume*")))  # the placeholder CV never ships

    def test_refuses_a_local_or_insecure_site_url(self):
        from django.core.management import call_command
        from django.core.management.base import CommandError

        with self.assertRaises(CommandError):
            call_command("build_site", site_url="http://127.0.0.1:8000")


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
                   EMAIL_HOST="smtp.gmail.com", EMAIL_HOST_USER="owner@example.com",
                   EMAIL_HOST_PASSWORD="test-only", DEFAULT_FROM_EMAIL="Portfolio <owner@example.com>")
class CMSSecurityTests(Base):
    def setUp(self):
        super().setUp()
        self.owner = User.objects.create_superuser(
            username="cms-owner", email="mdnahiduzzamandipu@gmail.com", password="Temporary-Password-9281!"
        )
        AdminSecurity.objects.create(user=self.owner, must_change_password=True)

    def test_dashboard_requires_owner_login_and_otp_verified_session(self):
        response = self.client.get(reverse("portfolio:cms_dashboard"))
        self.assertRedirects(response, "/admin/login?next=/admin-panel/")
        self.client.force_login(self.owner)
        response = self.client.get(reverse("portfolio:cms_dashboard"))
        self.assertRedirects(response, "/admin/login?next=/admin-panel/")

    def test_owner_login_requires_email_otp_then_forces_password_change(self):
        response = self.client.post(reverse("portfolio:cms_login"), {
            "email": self.owner.email, "password": "Temporary-Password-9281!",
        })
        self.assertRedirects(response, reverse("portfolio:cms_verify"))
        self.assertEqual(len(mail.outbox), 1)
        import re
        otp = re.search(r"\b(\d{6})\b", mail.outbox[-1].body).group(1)
        response = self.client.post(reverse("portfolio:cms_verify"), {"code": otp})
        self.assertRedirects(response, reverse("portfolio:cms_password_change"))
        security = AdminSecurity.objects.get(user=self.owner)
        self.assertTrue(security.must_change_password)
        self.assertTrue(security.temporary_password_consumed)
        response = self.client.post(reverse("portfolio:cms_password_change"), {
            "current_password": "Temporary-Password-9281!",
            "new_password": "A-Different-Strong-Password-2026!",
            "confirm_password": "A-Different-Strong-Password-2026!",
        })
        self.assertRedirects(response, reverse("portfolio:cms_dashboard"))
        security.refresh_from_db()
        self.assertFalse(security.must_change_password)
        self.assertTrue(self.client.session.get("cms_otp_verified"))

    def test_profile_and_section_content_is_database_driven(self):
        settings_row = SiteSettings.objects.get(pk=1)
        settings_row.headline = "A portfolio headline changed in the CMS"
        settings_row.save()
        response = self.client.get(reverse("portfolio:home"))
        self.assertContains(response, "A portfolio headline changed in the CMS")
        about = PortfolioSection.objects.get(section_id="about")
        about.visible = False
        about.save()
        response = self.client.get(reverse("portfolio:home"))
        self.assertContains(response, '<section id="about"', html=False)
        self.assertRegex(response.content.decode(), r'<section id="about"[^>]*\shidden')

    def test_private_upload_is_not_public_and_admin_preview_needs_owner_otp(self):
        from io import BytesIO
        from tempfile import TemporaryDirectory
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings
        from PIL import Image

        with TemporaryDirectory() as temp_media:
            image = Image.new("RGB", (8, 8), "blue")
            data = BytesIO()
            image.save(data, format="PNG")
            uploaded = SimpleUploadedFile("private-test.png", data.getvalue(), content_type="image/png")
            from django.conf import settings
            with override_settings(MEDIA_ROOT=temp_media, STORAGES={
                "default": {"BACKEND": "django.core.files.storage.FileSystemStorage",
                            "OPTIONS": {"location": temp_media}},
                "staticfiles": settings.STORAGES["staticfiles"],
            }):
                asset = MediaAsset.objects.create(title="Private test", file=uploaded,
                                                  publication=MediaAsset.Publication.PRIVATE)
                public_response = self.client.get(reverse("portfolio:media_file", args=[asset.pk]))
                self.assertEqual(public_response.status_code, 404)
                AdminSecurity.objects.filter(user=self.owner).update(must_change_password=False)
                self.client.force_login(self.owner)
                session = self.client.session
                session["cms_otp_verified"] = True
                session.save()
                private_response = self.client.get(reverse("portfolio:private_media_file", args=[asset.pk]))
                self.assertEqual(private_response.status_code, 200)
                self.assertEqual(private_response["Cache-Control"], "private, no-store")
                private_response.close()


class EditorialCmsTests(Base):
    def test_public_nav_hides_admin_login_but_admin_route_works(self):
        home = self.client.get(reverse("portfolio:home"))
        self.assertNotContains(home, 'class="nav__admin"')
        self.assertNotContains(home, 'class="drawer__admin"')
        self.assertNotContains(home, "Admin Login")
        self.assertContains(home, 'data-theme="light"')
        login = self.client.get("/admin/login")
        self.assertEqual(login.status_code, 200)
        self.assertContains(login, "Sign in")

    def test_blog_lists_published_posts_and_excludes_drafts_and_future_schedules(self):
        from datetime import timedelta
        from django.utils import timezone

        now = timezone.now()
        published = BlogPost.objects.create(title="Django notes", slug="django-notes", excerpt="A short note",
                                            body="## A heading\n\nText **bold**.", status="published", published_at=now)
        BlogPost.objects.create(title="Private draft", slug="private-draft", body="Draft only")
        BlogPost.objects.create(title="Future post", slug="future-post", body="Scheduled",
                                status="scheduled", published_at=now + timedelta(days=2))
        listing = self.client.get(reverse("portfolio:blog"))
        self.assertContains(listing, "Django notes")
        self.assertNotContains(listing, "Private draft")
        self.assertNotContains(listing, "Future post")
        article = self.client.get(published.get_absolute_url())
        self.assertEqual(article.status_code, 200)
        self.assertContains(article, "<h2>A heading</h2>", html=True)
        self.assertContains(article, "<strong>bold</strong>", html=True)

    def test_markdown_escapes_raw_html_and_rejects_javascript_links(self):
        from .markdown import render_markdown

        html = render_markdown('<script>alert("x")</script>\n\n[bad](javascript:alert(1))')
        self.assertNotIn("<script>", html)
        self.assertIn("&lt;script&gt;", html)
        self.assertNotIn('href="javascript:', html)

    def test_unpublished_blog_preview_requires_verified_owner(self):
        owner = User.objects.create_superuser(username="editorial-owner", email="mdnahiduzzamandipu@gmail.com",
                                              password="Strong-Test-Password-24!")
        draft = BlogPost.objects.create(title="Work in progress", slug="work-in-progress", body="Preview text")
        preview_url = draft.get_absolute_url() + "?preview=1"
        self.assertEqual(self.client.get(preview_url).status_code, 404)
        self.client.force_login(owner)
        session = self.client.session
        session["cms_otp_verified"] = True
        session.save()
        response = self.client.get(preview_url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["X-Robots-Tag"], "noindex, nofollow")
        self.assertEqual(response["Cache-Control"], "private, no-store")
        self.assertContains(response, "Preview only")

    def test_short_admin_dashboard_path_stays_owner_protected(self):
        response = self.client.get("/admin/")
        self.assertEqual(response.status_code, 302)
        self.assertIn("/admin/login", response["Location"])

    def test_verified_owner_can_open_admin_dashboard(self):
        owner = User.objects.create_superuser(username="dashboard-owner", email="mdnahiduzzamandipu@gmail.com",
                                              password="Strong-Test-Password-24!")
        self.client.force_login(owner)
        session = self.client.session
        session["cms_otp_verified"] = True
        session.save()
        response = self.client.get("/admin/")
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Traffic reporting")
        self.assertContains(response, "Recently edited projects")

    def test_project_duplicate_action_creates_unpublished_copy_with_links(self):
        from django.contrib import admin

        source = Project.objects.get(slug="citizencare")
        original_links = source.links.count()
        project_admin = admin.site._registry[Project]
        project_admin.duplicate_projects(None, Project.objects.filter(pk=source.pk))
        duplicate = Project.objects.get(slug=f"{source.slug}-copy-{source.pk}")
        self.assertFalse(duplicate.published)
        self.assertFalse(duplicate.featured)
        self.assertEqual(duplicate.links.count(), original_links)

    def test_editor_saves_before_and_after_revision_snapshots(self):
        from django.contrib import admin
        from types import SimpleNamespace
        from .models import ContentRevision

        project = Project.objects.get(slug="citizencare")
        previous = project.tagline
        project.tagline = "Edited in CMS test"
        request = SimpleNamespace(user=User.objects.create_superuser(
            username="revision-owner", email="mdnahiduzzamandipu@gmail.com", password="Unused-Test-Password!"),
            META={"REMOTE_ADDR": "127.0.0.1"})
        admin.site._registry[Project].save_model(request, project, SimpleNamespace(), change=True)
        revision = ContentRevision.objects.get(model_name="portfolio.Project", object_id=str(project.pk))
        self.assertEqual(revision.before["tagline"], previous)
        self.assertEqual(revision.after["tagline"], "Edited in CMS test")

    def test_owner_can_restore_a_content_revision_and_it_is_audited(self):
        from .admin import AuditAdminMixin
        from .models import CMSAuditLog, ContentRevision

        owner = User.objects.create_superuser(username="restore-owner", email="mdnahiduzzamandipu@gmail.com",
                                              password="Strong-Test-Password-24!")
        self.client.force_login(owner)
        session = self.client.session
        session["cms_otp_verified"] = True
        session.save()

        project = Project.objects.get(slug="citizencare")
        before = AuditAdminMixin._snapshot(project)
        project.tagline = "A later version"
        project.save()
        revision = ContentRevision.objects.create(
            user=owner, model_name=project._meta.label, object_id=str(project.pk), version=1,
            action="updated", before=before, after=AuditAdminMixin._snapshot(project),
        )
        project.tagline = "Current content to replace"
        project.save()
        url = reverse("admin:portfolio_contentrevision_restore", args=[revision.pk])
        self.assertEqual(self.client.get(url).status_code, 200)
        response = self.client.post(url, {"confirm": "restore"})
        self.assertRedirects(response, reverse("admin:portfolio_contentrevision_changelist"))
        project.refresh_from_db()
        self.assertEqual(project.tagline, "A later version")
        self.assertTrue(CMSAuditLog.objects.filter(action="restored", object_id=str(project.pk)).exists())
        changelist = self.client.get(reverse("admin:portfolio_contentrevision_changelist"))
        self.assertEqual(changelist.status_code, 200)

    def test_homepage_section_admin_loads_accessible_sorting_script(self):
        owner = User.objects.create_superuser(username="section-owner", email="mdnahiduzzamandipu@gmail.com",
                                              password="Strong-Test-Password-25!")
        self.client.force_login(owner)
        session = self.client.session
        session["cms_otp_verified"] = True
        session.save()
        response = self.client.get(reverse("admin:portfolio_portfoliosection_changelist"))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "js/admin-sortable.js")

    def test_revision_restore_rejects_unverified_visitor(self):
        from .models import ContentRevision

        project = Project.objects.get(slug="citizencare")
        revision = ContentRevision.objects.create(
            model_name=project._meta.label, object_id=str(project.pk), version=999,
            action="updated", before={}, after={"id": project.pk, "tagline": project.tagline},
        )
        response = self.client.post(
            reverse("admin:portfolio_contentrevision_restore", args=[revision.pk]), {"confirm": "restore"}
        )
        self.assertEqual(response.status_code, 302)
        self.assertIn("/admin/login", response["Location"])

    def test_maintenance_mode_returns_503_but_leaves_admin_accessible(self):
        site_settings = SiteSettings.get_solo()
        site_settings.maintenance_mode = True
        site_settings.maintenance_message = "Updating the portfolio now."
        site_settings.save()
        public = self.client.get(reverse("portfolio:home"))
        self.assertEqual(public.status_code, 503)
        self.assertContains(public, "Updating the portfolio now.", status_code=503)
        self.assertEqual(self.client.get(reverse("portfolio:cms_login")).status_code, 200)

    def test_pdf_library_rejects_non_pdf_and_files_over_size_limit(self):
        from django.core.exceptions import ValidationError
        from django.core.files.uploadedfile import SimpleUploadedFile
        from .models import MediaDocument

        invalid = MediaDocument(title="Invalid", file=SimpleUploadedFile("fake.pdf", b"not a PDF"))
        with self.assertRaises(ValidationError):
            invalid.full_clean()
        oversized = MediaDocument(title="Too big", file=SimpleUploadedFile("big.pdf", b"%PDF-" + b"0" * (12 * 1024 * 1024)))
        with self.assertRaises(ValidationError):
            oversized.full_clean()


# --------------------------------------------------------------------------- #
# Publishing: Render redirects visitors, admin can publish, build exports uploads
# --------------------------------------------------------------------------- #

@override_settings(SITE_URL="https://mdnahiduzzaman-dipu.pages.dev", PUBLIC_SITE_REDIRECT=True,
                   ALLOWED_HOSTS=["mdnahiduzzaman-dipu.onrender.com", "testserver"])
class PublicSiteRedirectTests(Base):
    HOST = {"HTTP_HOST": "mdnahiduzzaman-dipu.onrender.com"}

    def make_client(self):
        # The middleware reads its settings once, when the stack is built.
        from django.test import Client
        return Client()

    def test_visitors_on_the_django_host_go_to_the_published_site(self):
        r = self.make_client().get("/work/citizencare/?ref=x", **self.HOST)
        self.assertEqual(r.status_code, 302)
        self.assertEqual(r["Location"], "https://mdnahiduzzaman-dipu.pages.dev/work/citizencare/?ref=x")
        self.assertEqual(r["X-Robots-Tag"], "noindex")

    def test_admin_static_api_and_health_check_stay_on_the_django_host(self):
        client = self.make_client()
        for path in ("/admin/login", "/healthz/", "/api/contact/"):
            self.assertNotEqual(client.get(path, **self.HOST).status_code, 302, path)
        self.assertEqual(client.get("/admin/login", **self.HOST).status_code, 200)
        self.assertEqual(client.get("/healthz/", **self.HOST).status_code, 200)

    def test_post_requests_are_never_redirected(self):
        r = self.make_client().post("/api/contact/", {}, HTTP_ACCEPT="application/json", **self.HOST)
        self.assertEqual(r.status_code, 400)  # handled here (validation), not sent to the static site

    def test_verified_owner_can_preview_public_pages(self):
        owner = User.objects.create_superuser(username="owner-preview", email="mdnahiduzzamandipu@gmail.com",
                                              password="Strong-Test-Password-24!")
        client = self.make_client()
        client.force_login(owner)
        session = client.session
        session["cms_otp_verified"] = True
        session.save()
        self.assertEqual(client.get("/", **self.HOST).status_code, 200)

    @override_settings(PUBLIC_SITE_REDIRECT=False)
    def test_off_by_default(self):
        self.assertEqual(self.make_client().get("/", **self.HOST).status_code, 200)


class PublishTests(Base):
    def owner_client(self):
        owner = User.objects.create_superuser(username="owner-publish", email="mdnahiduzzamandipu@gmail.com",
                                              password="Strong-Test-Password-24!")
        self.client.force_login(owner)
        session = self.client.session
        session["cms_otp_verified"] = True
        session.save()
        return owner

    def test_publish_requires_the_verified_owner(self):
        r = self.client.post(reverse("portfolio:cms_publish"))
        self.assertEqual(r.status_code, 302)
        self.assertIn("/admin/login", r["Location"])

    def test_publish_is_post_only(self):
        self.owner_client()
        self.assertEqual(self.client.get(reverse("portfolio:cms_publish")).status_code, 405)

    @override_settings(GITHUB_PUBLISH_TOKEN="")
    def test_dashboard_explains_when_publishing_is_not_set_up(self):
        self.owner_client()
        r = self.client.get(reverse("portfolio:cms_dashboard"))
        self.assertContains(r, "Publishing is not set up yet")
        r = self.client.post(reverse("portfolio:cms_publish"), follow=True)
        self.assertContains(r, "Publishing is not set up")

    @override_settings(GITHUB_PUBLISH_TOKEN="github_pat_test", GITHUB_PUBLISH_REPO="owner/repo",
                       GITHUB_PUBLISH_WORKFLOW="publish-pages.yml", GITHUB_PUBLISH_REF="main")
    def test_publish_starts_the_workflow_and_is_rate_limited(self):
        from . import publishing
        self.owner_client()
        calls = []

        def fake_request(method, path, body=None):
            calls.append((method, path, body))
            return (204, {}) if method == "POST" else (200, {"workflow_runs": []})

        with mock.patch.object(publishing, "_request", side_effect=fake_request):
            first = self.client.post(reverse("portfolio:cms_publish"), follow=True)
            second = self.client.post(reverse("portfolio:cms_publish"), follow=True)
        self.assertContains(first, "Publishing started")
        self.assertContains(second, "less than a minute ago")
        posts = [c for c in calls if c[0] == "POST"]
        self.assertEqual(len(posts), 1)
        self.assertEqual(posts[0][1], "/dispatches")
        self.assertEqual(posts[0][2]["ref"], "main")

    @override_settings(GITHUB_PUBLISH_TOKEN="github_pat_test")
    def test_github_errors_are_reported_not_hidden(self):
        from . import publishing
        self.owner_client()
        with mock.patch.object(publishing, "_request",
                               side_effect=publishing.PublishError("GitHub rejected the publish token.")):
            r = self.client.post(reverse("portfolio:cms_publish"), follow=True)
        self.assertContains(r, "GitHub rejected the publish token.")
        self.assertNotContains(r, "Publishing started")

    def test_latest_run_summary(self):
        from . import publishing
        run = publishing._summarise({"workflow_runs": [{"status": "completed", "conclusion": "success",
                                                        "html_url": "https://github.com/x", "created_at": "t"}]})
        self.assertTrue(run["ok"])
        self.assertEqual(run["label"], "Published")
        self.assertIsNone(publishing._summarise({"workflow_runs": []}))


class StaticBuildMediaTests(Base):
    def build(self, *extra):
        import tempfile
        from pathlib import Path
        from django.conf import settings as dj
        from django.core.management import call_command

        out = Path(tempfile.mkdtemp(prefix="dist-test-", dir=dj.BASE_DIR))
        self.addCleanup(__import__("shutil").rmtree, out, True)
        call_command("build_site", "--site-url", "https://mdnahiduzzaman-dipu.pages.dev", "--out", str(out),
                     "--skip-migrate", *extra, stdout=__import__("io").StringIO())
        return out

    def test_default_build_links_no_uploaded_files_and_keeps_resume_url_working(self):
        out = self.build()
        home = (out / "index.html").read_text(encoding="utf-8")
        self.assertNotIn("/media/file/", home)
        redirects = (out / "_redirects").read_text(encoding="utf-8")
        self.assertRegex(redirects, r"(?m)^/resume\.pdf /static/files/\S+\.pdf 302$")

    def test_media_build_exports_every_linked_upload(self):
        out = self.build("--with-media")
        home = (out / "index.html").read_text(encoding="utf-8")
        linked = set(__import__("re").findall(r"/media/file/(\d+)/", home))
        self.assertTrue(linked, "the seeded profile photo should be linked")
        redirects = (out / "_redirects").read_text(encoding="utf-8")
        for asset_id in linked:
            exported = list((out / "media").glob(f"{asset_id}.*"))
            self.assertEqual(len(exported), 1, asset_id)
            self.assertGreater(exported[0].stat().st_size, 0)
            self.assertIn(f"/media/file/{asset_id}/ /media/{exported[0].name} 200", redirects)
        self.assertIn("/media/*", (out / "_headers").read_text(encoding="utf-8"))


class PageTitleTests(Base):
    def test_project_titles_name_the_owner_once(self):
        for project in Project.objects.filter(published=True, placeholder=False):
            html = self.client.get(project.get_absolute_url()).content.decode()
            title = html.split("<title>", 1)[1].split("</title>", 1)[0]
            self.assertEqual(title.count("MD Nahiduzzaman Dipu"), 1, title)


class ContributionCalendarTests(Base):
    SAMPLE = "".join(
        f'<td tabindex="0" data-date="2026-01-{d:02d}" id="contribution-day-component-{d % 7}-{d // 7}" '
        f'data-level="{min(d % 5, 4)}" class="ContributionCalendar-day"></td>'
        f'<tool-tip for="contribution-day-component-{d % 7}-{d // 7}">'
        f'{"No" if d % 5 == 0 else d % 5} contribution{"" if d % 5 == 1 else "s"} on January {d}th.</tool-tip>'
        for d in range(1, 32)
    )

    def test_parse_reads_dates_levels_and_counts(self):
        from . import contributions
        html = self.SAMPLE * 12  # about a year of cells
        data = contributions.parse(html.replace("2026-01-", "2026-01-"))
        self.assertGreaterEqual(len(data["days"]), 300)
        first = data["days"][0]
        self.assertEqual(first["date"], "2026-01-01")
        self.assertEqual((first["level"], first["count"]), (1, 1))

    def test_parse_rejects_a_page_without_a_calendar(self):
        from . import contributions
        with self.assertRaises(ValueError):
            contributions.parse("<html>rate limited</html>")

    def test_refresh_keeps_the_saved_calendar_when_github_is_unreachable(self):
        from urllib.error import URLError
        from . import contributions
        before = contributions.DATA_FILE.read_text(encoding="utf-8")
        with mock.patch.object(contributions, "urlopen", side_effect=URLError("offline")):
            updated, message = contributions.refresh()
        self.assertFalse(updated)
        self.assertIn("kept the saved calendar", message)
        self.assertEqual(contributions.DATA_FILE.read_text(encoding="utf-8"), before)

    def test_calendar_is_shaped_in_sunday_first_weeks(self):
        from . import contributions
        cal = contributions.calendar()
        self.assertIsNotNone(cal)
        self.assertTrue(all(len(week) == 7 for week in cal["weeks"][:-1]))
        self.assertEqual(sum(d["count"] for w in cal["weeks"] for d in w if d), cal["total"])

    def test_home_renders_the_calendar_without_third_party_requests(self):
        html = self.client.get(reverse("portfolio:home")).content.decode()
        self.assertIn('class="contrib reveal"', html)
        self.assertIn("contributions in the last year", html)
        self.assertNotIn("ghchart", html)


class CertificateLinkTests(Base):
    def test_creative_it_course_links_to_its_certificate(self):
        html = self.client.get(reverse("portfolio:home")).content.decode()
        self.assertIn("https://drive.google.com/file/d/1ksMgNZJDvxM_kG0_k0znViW_bfR3eOrB/view?usp=sharing", html)
        self.assertIn("View certificate", html)



class IntroVideoTests(Base):
    def test_youtube_links_of_every_common_shape_give_the_video_id(self):
        from .site_assets import youtube_id
        for url in ("https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ?si=abc",
                    "https://www.youtube.com/shorts/dQw4w9WgXcQ", "https://m.youtube.com/watch?feature=x&v=dQw4w9WgXcQ"):
            self.assertEqual(youtube_id(url), "dQw4w9WgXcQ", url)
        self.assertEqual(youtube_id("https://vimeo.com/123"), "")
        self.assertEqual(youtube_id(""), "")

    def test_no_button_while_no_video_is_set(self):
        with mock.patch.dict(profile.SITE, {"intro_video": ""}):
            html = self.client.get(reverse("portfolio:home")).content.decode()
        self.assertNotIn("data-video-open", html)
        self.assertNotIn("video-modal", html)

    def test_button_and_pop_up_appear_once_a_video_is_set(self):
        with mock.patch.dict(profile.SITE, {"intro_video": "https://youtu.be/dQw4w9WgXcQ"}):
            html = self.client.get(reverse("portfolio:home")).content.decode()
        self.assertIn("Watch intro", html)
        self.assertIn('href="https://www.youtube.com/watch?v=dQw4w9WgXcQ"', html)
        self.assertIn("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1", html)
        self.assertIn('<dialog class="video-modal"', html)


class FooterTests(Base):
    def footer(self, url):
        html = self.client.get(url).content.decode()
        self.assertEqual(html.count("<footer class=\"footer\">"), 1, url)
        return html, html.split('<footer class="footer">')[1].split("</footer>")[0]

    def test_one_shared_footer_with_every_link(self):
        for url in ("/", "/freelancing/", "/work/turfbari/", "/github/"):
            _, footer = self.footer(url)
            for label in ("Home", "About", "Expertise", "Projects", "Skills", "Experience", "Education", "Contact",
                          "Freelancing", "GitHub stars"):
                self.assertIn(f">{label}</a>", footer, url)
            self.assertIn('href="mailto:mdnahiduzzamandipu@gmail.com"', footer)
            for s in profile.SOCIALS:
                if s.get("primary"):
                    self.assertIn(f'href="{s["href"]}"', footer)
            self.assertIn("Download CV", footer)
            self.assertIn("All rights reserved.", footer)
            self.assertIn("Designed &amp; Developed by MD Nahiduzzaman Dipu", footer)
            self.assertIn('href="#top"', footer)
            html = self.client.get(url).content.decode()
            self.assertLess(html.index("<!--email_off-->"), html.index("mailto:", html.index("<body")), url)
            self.assertIn("<!--/email_off-->\n</body>", html)

    def test_section_links_point_at_sections_that_exist(self):
        import re
        html, footer = self.footer("/")
        anchors = re.findall(r'href="/#([a-z-]+)"', footer)
        self.assertGreaterEqual(len(anchors), 7)
        for a in anchors:
            self.assertIn(f'id="{a}"', html, a)


class FreelancingTests(Base):
    def test_page_renders_every_section_and_form(self):
        r = self.client.get(reverse("portfolio:freelancing"))
        self.assertEqual(r.status_code, 200)
        html = r.content.decode()
        self.assertIn("Let's Build Something <em>Meaningful.</em>", html)
        self.assertRegex(html, r'<img src="[^"]+" width="720" height="900" alt="[^"]*MD Nahiduzzaman Dipu')
        for anchor in ("services", "projects", "process", "stack", "why", "reviews", "start"):
            self.assertIn(f'id="{anchor}"', html)
        for label in ("Start a Project", "View My Work", "Discuss Project", "Leave a Review", "Email Me",
                      "Have a Project <em>in Mind?</em>"):
            self.assertIn(label, html)
        self.assertIn('action="/api/freelance/inquiry"', html)
        self.assertIn('action="/api/freelance/review"', html)
        self.assertIn('data-fl-slot="reviews"', html)
        self.assertIn('"@type": "ProfessionalService"', html)
        self.assertNotIn("Vision Lab", html)

    def test_project_cards_have_a_picture_a_badge_and_a_way_in(self):
        import re
        from . import freelance
        html = self.client.get(reverse("portfolio:freelancing")).content.decode()
        cards = dict(re.findall(r'<li class="fl-card" id="project-([a-z-]+)" data-group="([a-z]+)"', html))
        self.assertEqual(cards, {
            "pos-odelltech": "completed", "pothpradarshak": "completed", "turfbari": "ongoing", "addaplay": "ongoing",
            "citizencare": "personal", "meal-management": "personal", "jersportss": "personal"})
        for p in freelance.cards(freelance.projects()):
            self.assertTrue(p["images"], p["slug"])
            self.assertLessEqual(len(p["brief"]), 170, p["slug"])
            self.assertTrue(p["case_study"] or f'id="details-{p["slug"]}"' in html, p["slug"])
            if p["case_study"]:
                self.assertEqual(self.client.get(p["case_study"]).status_code, 200, p["case_study"])
        for value in ("all", "completed", "ongoing", "personal"):
            self.assertIn(f'data-filter="{value}"', html)

    def test_inquiry_form_keeps_every_field_the_function_reads(self):
        html = self.client.get(reverse("portfolio:freelancing")).content.decode()
        for name in ("name", "email", "company", "project_type", "description", "features", "budget", "timeline",
                     "additional", "website", "elapsed"):
            self.assertIn(f'name="{name}"', html)
        self.assertIn('<option value="discuss" selected>', html)
        self.assertIn('<option value="flexible" selected>', html)

    def test_reviews_section_has_an_empty_state_and_the_leave_a_review_card(self):
        html = self.client.get(reverse("portfolio:freelancing")).content.decode()
        section = html.split('id="reviews"')[1].split("<dialog")[0]
        self.assertIn("No reviews published yet.", section)
        self.assertNotIn("★", section)  # no placeholder ratings
        self.assertIn('<h2 id="leave-title">Worked with me?</h2>', section)
        self.assertIn("<p>Tell others how it went. I publish reviews once the email address is confirmed.</p>", section)
        self.assertIn("Leave a Review</a>", section)

    def test_nav_links_to_freelancing_and_marks_it_current(self):
        home = self.client.get(reverse("portfolio:home")).content.decode()
        self.assertIn('href="/freelancing/"', home)
        page = self.client.get(reverse("portfolio:freelancing")).content.decode()
        self.assertIn('class="nav__fl" aria-current="page"', page)

    def test_catalog_is_honest_about_where_work_came_from(self):
        data = self.client.get(reverse("portfolio:freelancing_catalog")).json()
        projects = {p["slug"]: p for p in data["projects"]}
        self.assertEqual(projects["pos-odelltech"]["kind"], "Internship project · O'dell Tech Ltd.")
        self.assertEqual(projects["pos-odelltech"]["client"], "")
        self.assertIn("startup", projects["turfbari"]["kind"])
        self.assertEqual(projects["addaplay"]["status"], "in-development")
        self.assertEqual(projects["addaplay"]["group"], "ongoing")
        for p in data["projects"]:
            self.assertEqual(p["client"], "", "no client names without confirmation")
            self.assertEqual(p["progress"], "", "no invented progress figures")
            self.assertNotIn("%", p["overview"])
        # GitHub links only for public repositories.
        self.assertEqual(projects["pos-odelltech"]["github"], "")
        self.assertEqual(projects["turfbari"]["github"], "")
        self.assertEqual(len(data["services"]), 6)

    def test_option_keys_match_the_cloudflare_function(self):
        import re
        from pathlib import Path
        from django.conf import settings
        from . import freelance
        js = (Path(settings.BASE_DIR) / "functions-lib" / "freelance.js").read_text(encoding="utf-8")
        for options in (freelance.PROJECT_TYPES, freelance.BUDGETS, freelance.TIMELINES):
            for key, label in options:
                self.assertRegex(js, rf'(?:"{re.escape(key)}"|\b{re.escape(key)}): "{re.escape(label)}"')

    def test_dashboard_shell_is_noindex_and_disallowed(self):
        html = self.client.get(reverse("portfolio:freelancing_admin")).content.decode()
        self.assertIn('content="noindex,nofollow"', html)
        self.assertIn("/admin/#/inquiries", html)  # retired: points to the main admin panel
        robots = self.client.get("/robots.txt").content.decode()
        self.assertIn("Disallow: /freelancing/admin/", robots)
        sitemap = self.client.get("/sitemap.xml").content.decode()
        self.assertIn("/freelancing/", sitemap)
        self.assertNotIn("/freelancing/admin/", sitemap)


class CmsSchemaTests(Base):
    def test_cms_schema_json_matches_the_models(self):
        """The Cloudflare admin edits D1 from functions-lib/cms-schema.json; run `manage.py export_cms_schema` after model changes."""
        import json
        from pathlib import Path
        from django.conf import settings
        from portfolio.management.commands.export_cms_schema import EDITABLE, describe
        saved = json.loads((Path(settings.BASE_DIR) / "functions-lib" / "cms-schema.json").read_text(encoding="utf-8"))
        current = json.loads(json.dumps({m.__name__: describe(m) for m in EDITABLE}, ensure_ascii=False))
        self.assertEqual(saved, current, "functions-lib/cms-schema.json is out of date: run python manage.py export_cms_schema")


class SecurityHeaderTests(Base):
    """The Content-Security-Policy must allow the analytics the pages really load, and nothing more."""

    def headers_for(self, pages):
        from portfolio.management.commands.build_site import Command
        return Command().headers(pages)

    def test_google_analytics_is_allowed_when_a_page_loads_its_tag(self):
        # The ID can come from Website Settings (D1), not only the environment.
        page = '<script async src="https://www.googletagmanager.com/gtag/js?id=G-TEST123"></script>'
        csp = self.headers_for({"index.html": page})
        self.assertIn("https://www.googletagmanager.com", csp)
        self.assertRegex(csp, r"connect-src [^;]*https://www\.google\.com")
        self.assertRegex(csp, r"connect-src [^;]*https://\*\.google-analytics\.com")

    def test_google_is_not_allowed_without_the_tag(self):
        with self.settings(GA4_MEASUREMENT_ID=""):
            csp = self.headers_for({"index.html": "<p>No analytics</p>"})
        self.assertNotIn("googletagmanager", csp)
        self.assertNotIn("https://www.google.com", csp)

    def test_cloudflare_web_analytics_beacon_is_allowed(self):
        csp = self.headers_for({"index.html": "<p>Hi</p>"})
        self.assertRegex(csp, r"script-src [^;]*https://static\.cloudflareinsights\.com")
        self.assertRegex(csp, r"connect-src [^;]*https://cloudflareinsights\.com")
