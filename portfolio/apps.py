from django.apps import AppConfig


class PortfolioConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "portfolio"

    def ready(self):
        # Editing content in the admin should be reflected in the assistant straight away.
        from django.db.models.signals import post_delete, post_save

        from .assistant import knowledge

        for model in self.get_models():
            if model.__name__ != "ContactMessage":
                post_save.connect(knowledge.invalidate, sender=model, dispatch_uid=f"kb-save-{model.__name__}")
                post_delete.connect(knowledge.invalidate, sender=model, dispatch_uid=f"kb-del-{model.__name__}")
