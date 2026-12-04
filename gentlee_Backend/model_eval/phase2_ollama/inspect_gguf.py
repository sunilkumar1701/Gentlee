"""Read selected public GGUF header fields without loading model tensors."""

import json
import struct
import sys


SCALARS = {0: "B", 1: "b", 2: "H", 3: "h", 4: "I", 5: "i", 6: "f", 7: "?", 10: "Q", 11: "q", 12: "d"}


def inspect(path):
    with open(path, "rb") as stream:
        def read(length):
            data = stream.read(length)
            if len(data) != length:
                raise ValueError("Truncated GGUF header")
            return data

        def integer(fmt):
            return struct.unpack("<" + fmt, read(struct.calcsize(fmt)))[0]

        def string():
            length = integer("Q")
            if length > 4_000_000:
                raise ValueError("Excessive GGUF string length")
            return read(length).decode("utf-8", "replace")

        def value(kind):
            if kind in SCALARS:
                return integer(SCALARS[kind])
            if kind == 8:
                return string()
            if kind == 9:
                element = integer("I")
                count = integer("Q")
                if count > 10_000_000:
                    raise ValueError("Excessive GGUF array length")
                if element in SCALARS:
                    size = struct.calcsize(SCALARS[element])
                    if count > 100:
                        stream.seek(size * count, 1)
                        return {"array_count": count, "element_type": element}
                    return [integer(SCALARS[element]) for _ in range(count)]
                if element == 8:
                    if count > 100:
                        for _ in range(count):
                            length = integer("Q")
                            stream.seek(length, 1)
                        return {"array_count": count, "element_type": element}
                    return [string() for _ in range(count)]
            raise ValueError(f"Unsupported GGUF value kind {kind}")

        if read(4) != b"GGUF":
            raise ValueError("Not GGUF")
        version = integer("I")
        tensors = integer("Q")
        metadata_count = integer("Q")
        selected = {}
        for _ in range(metadata_count):
            key = string()
            item = value(integer("I"))
            if key in {"general.architecture", "general.name", "general.file_type", "general.quantization_version", "general.basename", "general.size_label"} or key.endswith(".chat_template") or key.endswith(".context_length") or key.endswith(".eos_token_id") or key.endswith(".bos_token_id"):
                selected[key] = item
        return {"gguf_version": version, "tensor_count": tensors, "metadata_count": metadata_count, "selected": selected}


if __name__ == "__main__":
    print(json.dumps(inspect(sys.argv[1]), ensure_ascii=False, indent=2))
