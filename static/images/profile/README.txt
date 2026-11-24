PROFILE PHOTOS — drop your files here, then rebuild (python manage.py build_site).

These photos are NOT shown on the page. They are published at a public URL and
used for link previews and Google's structured data. Full explanation, including
what Google can and cannot do with them: PORTFOLIO_SETUP_GUIDE.md, section 7.

File names (exactly these — set in portfolio/profile.py → PROFILE_PHOTOS):

  md-nahiduzzaman-dipu.jpg               Main headshot. Square, 1200 x 1200 px.
                                         Used as the Person "image" in structured data.
  md-nahiduzzaman-dipu-professional.jpg  Formal portrait. 4:5, 1200 x 1500 px.
                                         Also added to structured data.
  md-nahiduzzaman-dipu-social.jpg        Share card. Exactly 1200 x 630 px.
                                         Replaces img/og.png in link previews
                                         (LinkedIn, WhatsApp, X, Facebook, Slack).

Format: JPEG, quality ~85, sRGB, under ~300 KB each. Face clearly visible,
plain background, same photo you use on LinkedIn and GitHub (consistency
helps search engines connect the profiles).

Resize, strip location data (EXIF/GPS) and compress in one step:

  python tools/optimize_images.py my-photo.jpg --out static/images/profile ^
         --name md-nahiduzzaman-dipu --widths 1200 --jpeg

  (that writes md-nahiduzzaman-dipu.jpg plus a .webp you can delete)

Only add photos you are happy for anyone to find, download and reuse.
