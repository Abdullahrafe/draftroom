"""Prints a timestamped transcript of a video. Needs faster-whisper: python transcribe.py <video>"""
import sys
from faster_whisper import WhisperModel

sys.stdout.reconfigure(encoding="utf-8")
segments, _ = WhisperModel("small", device="cpu", compute_type="int8").transcribe(sys.argv[1], vad_filter=True, beam_size=1)
line, at = "", 0
for s in segments:
    at = at if line else s.start
    line += s.text
    if len(line) > 400:
        print(f"[{int(at // 60)}:{int(at % 60):02d}]{line}")
        line = ""
if line:
    print(f"[{int(at // 60)}:{int(at % 60):02d}]{line}")
