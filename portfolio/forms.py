import re

from django import forms

from .models import ContactMessage

CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")

# Must match functions/api/contact.js — the same rules run on Cloudflare.
LIMITS = {"name": (2, 120), "subject": (3, 160), "company": (0, 160), "message": (20, 4000)}
MIN_FILL_MS = 2500  # a person can't fill the form faster than this; most bots do


def _one_line(value: str) -> str:
    return re.sub(r"\s+", " ", CONTROL.sub(" ", value)).strip()


class ContactForm(forms.Form):
    name = forms.CharField(min_length=LIMITS["name"][0], max_length=LIMITS["name"][1])
    email = forms.EmailField(max_length=200)
    subject = forms.CharField(min_length=LIMITS["subject"][0], max_length=LIMITS["subject"][1])
    opportunity = forms.ChoiceField(choices=ContactMessage.Opportunity.choices)
    company = forms.CharField(required=False, max_length=LIMITS["company"][1])
    message = forms.CharField(min_length=LIMITS["message"][0], max_length=LIMITS["message"][1], widget=forms.Textarea)
    # Spam traps: a field people never see, and how long the form was open.
    website = forms.CharField(required=False)
    elapsed = forms.IntegerField(required=False)

    def clean_name(self):
        return _one_line(self.cleaned_data["name"])

    def clean_subject(self):
        return _one_line(self.cleaned_data["subject"])

    def clean_company(self):
        return _one_line(self.cleaned_data.get("company", ""))

    def clean_message(self):
        return CONTROL.sub(" ", self.cleaned_data["message"]).strip()

    def is_spam(self) -> bool:
        data = self.cleaned_data
        if data.get("website"):
            return True
        elapsed = data.get("elapsed")
        return elapsed is not None and elapsed < MIN_FILL_MS
