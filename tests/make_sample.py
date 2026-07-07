import wave
import math

path = 'tests/sample.wav'
with wave.open(path, 'wb') as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(16000)
    frames = bytearray()
    for i in range(16000):
        val = int(16000 * math.sin(2 * math.pi * 440 * i / 16000))
        frames.extend((val & 0xFF, (val >> 8) & 0xFF))
    w.writeframes(frames)
print(path)
