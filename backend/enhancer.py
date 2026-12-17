"""
enhancer.py  -  real-time frame enhancement for The Yellow Line
Runs BEFORE YOLOv8 on every processed frame.

Steps (each can be switched off):
  1. Gaussian denoise   - light blur to suppress sensor / compression noise
  2. CLAHE              - local contrast boost on the lightness channel only
  3. Unsharp mask       - restores edges softened by the denoise step

The frame keeps its ORIGINAL size, so bounding-box coordinates
sent to the frontend stay valid. YOLOv8 resizes to 640 internally.
"""
import cv2


def enhance(frame, use_denoise=True, use_clahe=True, use_sharpen=True):
    out = frame

    if use_denoise:
        out = cv2.GaussianBlur(out, (3, 3), 0)

    if use_clahe:
        lab = cv2.cvtColor(out, cv2.COLOR_BGR2LAB)
        l, a, b = cv2.split(lab)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        l = clahe.apply(l)
        out = cv2.cvtColor(cv2.merge((l, a, b)), cv2.COLOR_LAB2BGR)

    if use_sharpen:
        blur = cv2.GaussianBlur(out, (0, 0), 1.5)
        out = cv2.addWeighted(out, 1.5, blur, -0.5, 0)

    return out


if __name__ == "__main__":
    # quick self-test: python enhancer.py some_image.jpg
    import sys, time
    img = cv2.imread(sys.argv[1])
    t = time.time()
    res = enhance(img)
    print(f"enhance() took {(time.time() - t) * 1000:.1f} ms on {img.shape[1]}x{img.shape[0]}")
    cv2.imwrite("enhanced_preview.jpg", cv2.hconcat([img, res]))
    print("saved enhanced_preview.jpg (original | enhanced)")
