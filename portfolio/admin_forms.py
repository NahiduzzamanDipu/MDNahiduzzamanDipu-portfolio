from django import forms
from django.contrib.auth import password_validation


class OwnerLoginForm(forms.Form):
    email = forms.EmailField(max_length=200)
    password = forms.CharField(widget=forms.PasswordInput, strip=False)


class OTPForm(forms.Form):
    code = forms.RegexField(regex=r"^\d{6}$", max_length=6, min_length=6,
                            widget=forms.TextInput(attrs={"inputmode": "numeric", "autocomplete": "one-time-code"}))


class OwnerPasswordChangeForm(forms.Form):
    current_password = forms.CharField(widget=forms.PasswordInput, strip=False)
    new_password = forms.CharField(widget=forms.PasswordInput, strip=False)
    confirm_password = forms.CharField(widget=forms.PasswordInput, strip=False)

    def __init__(self, *args, user, **kwargs):
        self.user = user
        super().__init__(*args, **kwargs)

    def clean_current_password(self):
        password = self.cleaned_data["current_password"]
        if not self.user.check_password(password):
            raise forms.ValidationError("That current password did not match.")
        return password

    def clean(self):
        data = super().clean()
        password = data.get("new_password")
        if password and data.get("confirm_password") and password != data["confirm_password"]:
            self.add_error("confirm_password", "The new passwords do not match.")
        if password:
            try:
                password_validation.validate_password(password, self.user)
            except forms.ValidationError as exc:
                self.add_error("new_password", exc)
        return data
