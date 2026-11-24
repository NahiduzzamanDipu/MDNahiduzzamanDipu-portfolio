from django.core.management.base import BaseCommand

from portfolio import seed


class Command(BaseCommand):
    help = (
        "Sync the database with portfolio/seed.py. Projects are updated by slug; "
        "use --reset to wipe and reload everything (destroys admin edits and uploads)."
    )

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete existing content first.")

    def handle(self, *args, reset=False, **options):
        seed.sync(reset=reset)
        self.stdout.write(self.style.SUCCESS("Portfolio content synced."))
