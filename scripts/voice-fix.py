# 품사에 따라 소리가 다른 단어의 바로 읽은 음성 만들기 (12/29)
#   src/speech/voiceFix.json (카드 번호·글 → 발음 기호) → public/voice-fix/{f,fm}/<key>.ogg
#
#   python -m venv .venv && .venv/bin/pip install kokoro-onnx soundfile numpy
#   모델 둘(kokoro-v1.0.onnx, voices-v1.0.bin): github.com/thewh1teagle/kokoro-onnx 의 Releases 「model-files-v1.0」
#   .venv/bin/python scripts/voice-fix.py <모델 폴더> [--all]     (있는 파일은 건너뛴다. --all 이면 모두 다시)
#
# 목소리와 형식은 gen.mjs(README 「자연스러운 발음」)와 같다: af_heart, am_michael, opus 48kHz 모노 24k.
# 앞 40ms, 뒤 120ms 만 남겨 받아 둔 음성과 길이를 맞춘다. ffmpeg 가 있어야 한다.
import json
import os
import re
import subprocess
import sys
import tempfile

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'voice-fix')
VOICES = {'f': 'af_heart', 'fm': 'am_michael'}


def audio_key(text):
    """src/speech/audioKey.ts 와 같은 셈"""
    s = re.sub(r'\s+', ' ', re.sub(r'[\[\]]', '', text)).strip().lower()
    a, b = 0x811C9DC5, 0x4AB3D0BA
    for c in s:
        a = ((a ^ ord(c)) * 16777619) & 0xFFFFFFFF
        b = ((b ^ ord(c)) * 2246822519) & 0xFFFFFFFF
    return f'{a:08x}{b:08x}'


def trim(x, sr, head=0.04, tail=0.12):
    n = sr // 100
    e = np.array([np.sqrt((x[i : i + n] ** 2).mean()) for i in range(0, len(x) - n, n)])
    on = np.nonzero(e > e.max() * 0.03)[0]
    a = max(0, int(on[0] * n - head * sr))
    b = int((on[-1] + 1) * n + tail * sr)
    x = x[a:b]
    return np.concatenate([x, np.zeros(max(0, b - a - len(x)), x.dtype)])


def main():
    model = sys.argv[1]
    again = '--all' in sys.argv
    with open(os.path.join(ROOT, 'src', 'speech', 'voiceFix.json'), encoding='utf-8') as f:
        fix = json.load(f)
    todo = {audio_key(t): ipa for part in ('words', 'texts') for t, ipa in fix[part].items()}
    k = Kokoro(os.path.join(model, 'kokoro-v1.0.onnx'), os.path.join(model, 'voices-v1.0.bin'))
    for kind, voice in VOICES.items():
        folder = os.path.join(OUT, kind)
        os.makedirs(folder, exist_ok=True)
        for f in os.listdir(folder):  # 목록에서 빠진 글의 파일은 지운다
            if f.endswith('.ogg') and f[:-4] not in todo:
                os.remove(os.path.join(folder, f))
        made = 0
        for key, ipa in todo.items():
            out = os.path.join(folder, f'{key}.ogg')
            if os.path.exists(out) and not again:
                continue
            x, sr = k.create(ipa, voice=voice, speed=1.0, is_phonemes=True)
            with tempfile.NamedTemporaryFile(suffix='.wav') as t:
                sf.write(t.name, trim(x, sr), sr)
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t.name, '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '24k', out], check=True)
            made += 1
        size = sum(os.path.getsize(os.path.join(folder, f)) for f in os.listdir(folder))
        print(f'{kind}: 새로 {made}개, 모두 {len(os.listdir(folder))}개 ({size / 1e6:.2f}MB)')


if __name__ == '__main__':
    main()
