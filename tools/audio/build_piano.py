"""The piano's notes: python3 tools/audio/build_piano.py <folder with C2.mp3 Fs2.mp3 …>

Eleven notes of the Salamander Grand Piano (Alexander Holm, CC BY 3.0; the set at https://tonejs.github.io/audio/salamander/)
go into one file, public/audio/sfx/piano.mp3, each in a slot of SLOT seconds that starts with LEAD of silence. The game
(src/game/play/pianoSound.ts) finds the attack of each and plays the notes between them by changing the speed.
"""
import os
import subprocess
import sys

import numpy as np

NOTES = ['C2', 'Fs2', 'C3', 'Fs3', 'C4', 'Fs4', 'C5', 'Fs5', 'C6', 'Fs6', 'C7']
RATE, SLOT, LEAD = 32000, 5.0, 0.15
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'audio', 'sfx', 'piano.mp3')

src = os.path.abspath(sys.argv[1])
n = int(SLOT * RATE)
out = np.zeros(n * len(NOTES), np.float32)
for i, name in enumerate(NOTES):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(src, name + '.mp3'), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32).copy()
    a = a[max(0, int(np.argmax(np.abs(a) > 0.02 * np.abs(a).max())) - int(0.004 * RATE)):][:n - int((LEAD + 0.1) * RATE)]
    a *= np.minimum(1, (len(a) - np.arange(len(a))) / (1.2 * RATE))          # out before the slot ends
    a *= 0.12 / np.sqrt(np.mean(a[:RATE // 2] ** 2))          # the same loudness in the first half second
    a *= min(1.0, 0.95 / np.abs(a).max())
    at = i * n + int(LEAD * RATE)
    out[at:at + len(a)] = a
    print(name, round(float(np.abs(a).max()), 2), round(float(np.sqrt(np.mean(a[:RATE // 2] ** 2))), 3))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', '64k', OUT], input=out.tobytes(), check=True)
print(os.path.getsize(OUT) // 1024, 'KB')
