"""DEV-591: ordinary phone photos are read, not refused as IMAGE_LIMIT.

Covers the shared opener used by source material (preprocess.parse) and product photos
(photos._open): HDR JPEG with a gain map, animated WebP, multi-picture HEIC, 50MP+ photos and
long captures.
"""

import io

import pillow_heif
import pytest
from PIL import Image

from app.source_analysis import photo_extract, photos
from app.source_analysis import preprocess as p
from tests.test_source_analysis import PREFIX, create, source_settings  # noqa: F401

ORANGE, BLUE = (220, 120, 30), (30, 60, 220)


def encode(image, fmt, **save):
    out = io.BytesIO()
    image.save(out, fmt, **save)
    return out.getvalue()


def hdr_jpeg(size=(4000, 3000)):
    """A phone HDR JPEG: the photo plus a small gain map as a second MPF picture."""
    gain = Image.new("RGB", (size[0] // 4, size[1] // 4), (10, 10, 10))
    return encode(Image.new("RGB", size, ORANGE), "MPO", save_all=True, append_images=[gain])


def close(pixel, colour, slack=6):
    return all(abs(a - b) <= slack for a, b in zip(pixel, colour, strict=True))


def test_AC_SRC_8_hdr_jpeg_with_gain_map_reads_the_photo():
    data = hdr_jpeg()
    assert p.identify(data, "IMG_0001.jpg") == "image/jpeg"
    with Image.open(io.BytesIO(data)) as raw:
        assert raw.n_frames == 2  # what used to be refused
    image = p.open_image(data)
    assert image.size == (4000, 3000) and image.mode == "RGB"
    assert close(image.getpixel((10, 10)), ORANGE)
    # Product photos use the same opener.
    assert photos._open(data).size == (4000, 3000)


def test_AC_SRC_8_animated_webp_keeps_the_first_picture():
    first, second = Image.new("RGB", (64, 48), ORANGE), Image.new("RGB", (64, 48), BLUE)
    data = encode(first, "WEBP", save_all=True, append_images=[second], lossless=True)
    assert p.identify(data, "a.webp") == "image/webp"
    assert close(p.open_image(data).getpixel((5, 5)), ORANGE)


def test_AC_SRC_8_multi_picture_heic_keeps_the_primary_picture():
    heif = pillow_heif.from_pillow(Image.new("RGB", (64, 48), ORANGE))
    heif.add_from_pillow(Image.new("RGB", (32, 24), BLUE))
    out = io.BytesIO()
    heif.save(out, format="HEIF", primary_index=0)
    data = out.getvalue()
    assert p.identify(data, "a.heic") == "image/heic"
    image = p.open_image(data)
    assert image.size == (64, 48) and close(image.getpixel((5, 5)), ORANGE, slack=20)


@pytest.mark.parametrize("brand", [b"heim", b"heis", b"hevm", b"hevs"])
def test_AC_SRC_8_multi_picture_heic_brands_are_accepted(brand):
    data = b"\x00\x00\x00\x18ftyp" + brand + b"\x00" * 12
    assert p.identify(data, "a.heic") == "image/heic"


@pytest.mark.parametrize(
    "size",
    [
        (8160, 6120),  # 50MP phone mode
        (11000, 8200),  # above twice the old 40MP limit, where Pillow refused at open
    ],
)
def test_AC_SRC_8_large_jpeg_is_reduced_below_the_pixel_budget(size):
    data = encode(Image.new("L", size, 128), "JPEG")
    image = p.open_image(data)
    assert image.width * image.height <= p.IMAGE_MAX_PIXELS
    assert image.mode == "RGB"
    assert abs(image.width / image.height - size[0] / size[1]) < 0.01


def test_AC_SRC_8_large_jpeg_keeps_the_least_reduction_that_fits():
    # 41MP needs only half scale; it must not drop to a quarter (OCR reads the result).
    image = p.open_image(encode(Image.new("L", (7400, 5550), 128), "JPEG"))
    assert p.IMAGE_MAX_PIXELS / 4 <= image.width * image.height <= p.IMAGE_MAX_PIXELS


def test_AC_SRC_8_large_jpeg_still_turns_upright_after_reduced_decode():
    exif = Image.Exif()
    exif[0x0112] = 6  # stored landscape, shown rotated 90 degrees
    data = encode(Image.new("L", (9000, 6000), 128), "JPEG", exif=exif)
    image = p.open_image(data)
    assert image.height > image.width
    assert image.width * image.height <= p.IMAGE_MAX_PIXELS


def test_AC_SRC_8_large_hdr_jpeg_is_reduced_too():
    image = p.open_image(hdr_jpeg((8160, 6120)))
    assert image.width * image.height <= p.IMAGE_MAX_PIXELS


def test_AC_SRC_8_large_png_is_reduced_until_the_full_decode_cap():
    image = p.open_image(encode(Image.new("L", (8000, 6250), 9), "PNG"))  # exactly 50MP
    assert image.width * image.height <= p.IMAGE_MAX_PIXELS
    # Above the full-decode cap a non-JPEG is still refused before decoding.
    with pytest.raises(p.PreparationError, match="IMAGE_LIMIT"):
        p.open_image(encode(Image.new("L", (8000, 6251), 9), "PNG"))


def test_AC_SRC_8_broken_file_is_still_invalid_image():
    with pytest.raises(p.PreparationError, match="INVALID_IMAGE"):
        p.open_image(b"\xff\xd8\xff" + b"\x00" * 64)


def test_AC_SRC_8_fit_for_ocr_keeps_long_captures_within_the_strip_limit():
    limit = p.OCR_MAX_TILES * p.OCR_TILE_STEP
    for size in [(1000, 40000), (1080, 33281), (2800, 36000), (4000, 52000)]:
        fitted = p.fit_for_ocr(Image.new("L", size))
        assert p._ocr_strip_height(*fitted.size) <= limit
        assert abs(fitted.width / fitted.height - size[0] / size[1]) < 0.01
    small = Image.new("L", (1080, 2400))
    assert p.fit_for_ocr(small) is small


def test_AC_SRC_8_long_capture_is_read_instead_of_refused(monkeypatch):
    seen = []

    def ocr(tile):
        seen.append(tile.size)
        return [{"id": "s0", "text": "감귤 5kg", "confidence": 0.99, "box": [0.1, 0.1, 0.8, 0.9]}]

    monkeypatch.setattr(p, "_upright", lambda image: (image, 0))
    monkeypatch.setattr(p, "_ocr", ocr)
    monkeypatch.setattr(p, "qr_regions", lambda image: [])
    monkeypatch.setattr(photo_extract, "find_photos", lambda *args: [])
    data = encode(Image.new("RGB", (900, 40000), (250, 250, 250)), "PNG")  # 36MP, 41+ strips
    pages = p.parse(data, "image/png")
    assert len(pages) == 1 and pages[0]["spans"]
    assert 0 < len(seen) <= p.OCR_MAX_TILES


def test_AC_SRC_8_hdr_jpeg_is_read_as_source_material(monkeypatch):
    monkeypatch.setattr(p, "_upright", lambda image: (image, 0))
    monkeypatch.setattr(p, "_ocr", lambda tile: [])
    monkeypatch.setattr(p, "qr_regions", lambda image: [])
    monkeypatch.setattr(photo_extract, "find_photos", lambda *args: [])
    pages = p.parse(hdr_jpeg((1200, 900)), "image/jpeg")
    assert len(pages) == 1 and pages[0]["image"]


def test_AC_SRC_9_hdr_jpeg_uploads_as_a_product_photo(client, login):
    h = login("u-kang")
    batch = create(client, h)
    response = client.post(
        f"{PREFIX}/{batch['id']}/sources",
        headers=h,
        data={"batchVersion": batch["version"], "common": "true", "originalPhoto": "true"},
        files={"file": ("IMG_0001.jpg", hdr_jpeg((1600, 1200)), "image/jpeg")},
    )
    assert response.status_code == 201, response.text
    assert response.json()["status"] == "PREPARED"
