OPTIONAL PUBLIC PHOTO GALLERY (/photos/) — currently TURNED OFF.

You asked for your photos not to be displayed on the site, so the gallery is
disabled (portfolio/profile.py → PHOTO_GALLERY_PUBLIC = False). Files placed
here are ignored while it is off.

For profile photos used in link previews and structured data (not displayed),
use static/images/profile/ instead — see the README there.

Turning the gallery on (PHOTO_GALLERY_PUBLIC = True) is the most reliable way
to get photos into Google Images, because Google indexes images it can see on
a page. Then: name files after yourself (md-nahiduzzaman-dipu-graduation.jpg),
add captions in PHOTO_CAPTIONS, and rebuild. See PORTFOLIO_SETUP_GUIDE.md §7.
