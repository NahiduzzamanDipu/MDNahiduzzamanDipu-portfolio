PROFILE PHOTOS — drop your files here, then rebuild (python manage.py build_site).

The main portrait appears in the About section and represents you in Person
structured data and the image sitemap. A small WebP rendition appears in the
header. The social JPG is used for Open Graph and X link previews. These files
are public and may be indexed or downloaded. Full explanation:
PORTFOLIO_SETUP_GUIDE.md, section 7.

File names (exactly these — set in portfolio/profile.py → PROFILE_PHOTOS):

  md-nahiduzzaman-dipu.jpg               Main portrait. 4:5, 1200 x 1500 px.
                                         Visible in About and used in Person data.
  md-nahiduzzaman-dipu-professional.jpg  Formal portrait. 4:5, 1200 x 1500 px.
                                         Also added to structured data.
  md-nahiduzzaman-dipu-social.jpg        Generated share card. Exactly 1200 x 630 px.
                                         Created from the main portrait and portfolio
                                         palette by python tools/make_og_image.py.
                                         Used in Open Graph and X link previews.

Format: JPEG, quality ~85, sRGB, under ~300 KB each. Face clearly visible,
plain background, same photo you use on LinkedIn and GitHub (consistency
helps search engines connect the profiles).

Resize, strip location data (EXIF/GPS) and compress in one step:

  python tools/optimize_images.py my-photo.jpg --out static/images/profile ^
         --name md-nahiduzzaman-dipu --widths 1200 --jpeg

  (that writes md-nahiduzzaman-dipu.jpg plus a .webp you can delete)

Only add photos you are happy for anyone to find, download and reuse.
