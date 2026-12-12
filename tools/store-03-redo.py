"""
8장 세트의 03-reliable(출퇴근 알람 목록) 한 장만 새 원본 캡처로 다시 그린다(2026-12-09).
문구·틀·소품은 승낙받은 store-pano-copy.json 의 "reliable" 그대로, 그리는 코드는 store-shot.py 를 읽기만 한다.
(배너가 9개 언어 모두에 뜨게 바뀌어서 8개 언어 원본 02_alarmlist.png 만 새로 찍었다. 한국어는 그대로 둔다.)

사용 예:
  python3 tools/store-03-redo.py --lang en --size 1080x1920 \
      --in store-assets/screenshots/i18n-2026-12-09/en \
      --out store-assets/store-shots/final8/play/en
"""
import argparse, importlib.util, json, os

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("store_shot", os.path.join(HERE, "store-shot.py"))
ss = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ss)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", required=True)
    ap.add_argument("--size", required=True, choices=["1080x1920", "1206x2622", "2064x2752"])
    ap.add_argument("--in", dest="inp", required=True, help="새 원본 캡처 폴더(02_alarmlist.png, 읽기만)")
    ap.add_argument("--out", required=True)
    ap.add_argument("--copy", default=os.path.join(HERE, "store-pano-copy.json"))
    a = ap.parse_args()
    W, H = map(int, a.size.split("x"))
    ss.set_lang_fonts(a.lang)
    copy = json.load(open(a.copy, encoding="utf-8"))[a.lang]
    c = dict(copy["reliable"], _idx=2)  # store-pano.py make_rest 와 같은 값(좌우 배치가 같게)
    os.makedirs(a.out, exist_ok=True)
    out = os.path.join(a.out, "03-reliable.png")
    ss.make(os.path.join(a.inp, c["src"]), out, W, H, c)
    print("만듦", out)


if __name__ == "__main__":
    main()
