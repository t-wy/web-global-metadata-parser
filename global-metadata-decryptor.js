function arrEqual(
    a, b
) {
    // same reference
    if (a === b) return true;
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; ++i) if (a[i] !== b[i]) return false;
    return true;
}

async function deobfuscate_global_metadata(
    global_metadata_raw
) {
    var magic = global_metadata_raw.slice(0, 4);
    if (
        arrEqual(magic, [ 0xaf, 0x1b, 0xb1, 0xfa ])
    ) {
        // or handle obfuscators that does not change magic here
        return [global_metadata_raw, null];
    } else if (
        arrEqual(magic, [ 0x94, 0x43, 0x72, 0x12 ])
    ) {
        // tprt (android)
        try {
            return [
                await deobfuscate_global_metadata_tprt_android(global_metadata_raw), "Tencent ACE / TPRT / anort (Android)"
            ];
        } catch {
            throw Error("WIP: Tencent ACE / TPRT / anort (Android) obfuscated metadata not yet supported.");
        }
    } else if (
        arrEqual(magic, [ 0x80, 0x52, 0x1F, 0x6F ])
    ) {
        // tprt (ios)
        throw Error("WIP: Tencent ACE / TPRT / anort (iOS) obfuscated metadata not yet supported.");
    } else {
        // may check 128-byte xor
        throw Error("Magic number not match.");
    };
}

async function deobfuscate_global_metadata_tprt_android(
    global_metadata_raw,
    ARG3_CONST
) {
    console.assert(arrEqual(
        global_metadata_raw.slice(0, 4),
        [ 0x94, 0x43, 0x72, 0x12 ])
    );
    if (ARG3_CONST === undefined) {
        ARG3_CONST = 0xD96603C0;
    };
    const size = global_metadata_raw.length;
    if (size <= 8) {
        throw Error("Metadata file too small.");
    };
    const result = global_metadata_raw.slice();
    const keyByte = (ARG3_CONST >>> 16) & 0xff;
    if (keyByte === 0) keyByte = 0x87;
    const aesKey = ARG3_CONST.toString(16).padStart(8, 0).repeat(2).split("").map(c=>c.charCodeAt(0));
    if (size >= 0x100000) {
        for (var i = 8; i < 0x1000; ++i) {
            result[i] ^= keyByte;
        };
        if (size >= 0x1000) {
            const cipher = aes128dec(aesKey);
            const iv = new Uint8Array(new Array(16).fill().map((a,b)=>b+2));
            for (
                var start = 0x1000;
                start < size && start < 0x5000;
                start += 0x800
            ) {
                const end = start + 0x800 > size ? size : start + 0x800;
                if ((end - start) % 16 !== 0) break;
                result.set(cbcDecrypt(cipher, iv, result.slice(start, end)), start);
            };
        }
        if (size >= 0x11000) {
            // full 0x10000 blocks, last incomplete block use full
            for (var start = 0x11000; start < size; start += 0x10000) {
                const end = start + 0x10000 > size ? size : start + 0x4000;
                for (var i = start; i < end; ++i) {
                    result[i] ^= keyByte;
                };
            };
        }
    } else {
        for (var i = 8; i < size; ++i) {
            result[i] ^= keyByte;
        };
    }
    // version 39
    const CHECK_OFFSETS = [
        0x08, 0x0C, 0x10, 0x14, 0x18, 0x1C, 0x20, 0x24, 0x28, 0x2C, 0x30, 0x34,
        0x58, 0x5C, 0x60, 0x64, 0x68, 0x6C,
        0x88, 0x8C, 0x90, 0x94, 0x98, 0x9C, 0xA0, 0xA4,
    ];
    for (const off of CHECK_OFFSETS) {
        if (off + 4 >= size) {
            throw Error("Metadata file too small.");
        };
        const v = (
            result[off] |
            (result[off + 1] << 8) |
            (result[off + 2] << 16) |
            ((result[off + 3] << 24) >>> 0)
        );
        if (v >= size) {
            throw Error("Tencent ACE / TPRT / anort (Android) obfuscation failed.");
        };
    }
    result.set([ 0xaf, 0x1b, 0xb1, 0xfa ], 0);
    result.set([ 0, 0, 0, 0 ], 4);
    result[4] = 39;
    return result;
}