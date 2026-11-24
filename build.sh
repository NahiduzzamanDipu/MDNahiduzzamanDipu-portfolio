#!/usr/bin/env bash
# Build step for Render (and any other Linux host): install, collect static files, migrate.
# Migrations also load the portfolio content from portfolio/seed.py.
set -o errexit

pip install -r requirements.txt
python manage.py collectstatic --noinput
python manage.py migrate --noinput
python manage.py createcachetable
