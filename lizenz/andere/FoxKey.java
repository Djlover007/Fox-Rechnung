package de.foxobd.lizenz;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/** Schlüssel prüfen und erstellen, gleiche Rechnung wie lizenz/src/foxkey.js in Fox-Rechnung. */
public final class FoxKey {
    private static final String ABC = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    private static final BigInteger P = hex("FFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF");
    private static final BigInteger N = hex("FFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551");
    private static final BigInteger B = hex("5AC635D8AA3A93E7B3EBBD55769886BC651D06B0CC53B0F63BCE3C3E27D2604B");
    private static final BigInteger[] G = {
        hex("6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296"),
        hex("4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5")};
    private static final BigInteger TWO = BigInteger.valueOf(2), THREE = BigInteger.valueOf(3);

    private FoxKey() {}

    private static BigInteger hex(String s) {
        return new BigInteger(s, 16);
    }

    private static BigInteger[] add(BigInteger[] a, BigInteger[] b) {
        if (a == null) return b;
        if (b == null) return a;
        BigInteger m;
        if (a[0].equals(b[0])) {
            if (a[1].add(b[1]).mod(P).signum() == 0) return null;
            m = a[0].multiply(a[0]).multiply(THREE).subtract(THREE).multiply(a[1].multiply(TWO).modInverse(P)).mod(P);
        } else {
            m = b[1].subtract(a[1]).multiply(b[0].subtract(a[0]).modInverse(P)).mod(P);
        }
        BigInteger x = m.multiply(m).subtract(a[0]).subtract(b[0]).mod(P);
        return new BigInteger[]{x, m.multiply(a[0].subtract(x)).subtract(a[1]).mod(P)};
    }

    private static BigInteger[] mul(BigInteger k, BigInteger[] p) {
        BigInteger[] r = null;
        for (int i = 0; i < k.bitLength(); i++) {
            if (k.testBit(i)) r = add(r, p);
            p = add(p, p);
        }
        return r;
    }

    private static byte[] b32(BigInteger v) {
        byte[] b = v.toByteArray(), o = new byte[32];
        int n = Math.min(32, b.length);
        System.arraycopy(b, b.length - n, o, 32 - n, n);
        return o;
    }

    private static BigInteger num(byte[] b) {
        return new BigInteger(1, b);
    }

    private static byte[] sha(String alg, byte[] b) throws Exception {
        return MessageDigest.getInstance(alg).digest(b);
    }

    private static byte[] utf(String s) {
        return s.getBytes(StandardCharsets.UTF_8);
    }

    private static String b64(byte[] b) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    private static BigInteger[] point(String pub) {
        byte[] b = Base64.getUrlDecoder().decode(pub.substring(4));
        BigInteger x = num(Arrays.copyOfRange(b, 1, b.length)), q = x.pow(3).subtract(x.multiply(THREE)).add(B).mod(P);
        BigInteger y = q.modPow(P.add(BigInteger.ONE).shiftRight(2), P);
        if (b.length != 33 || !y.multiply(y).mod(P).equals(q)) throw new IllegalArgumentException("ungültiger Code");
        return new BigInteger[]{x, y.testBit(0) == (b[0] == 3) ? y : P.subtract(y)};
    }

    private static BigInteger msg(String app, String dev) throws Exception {
        return num(sha("SHA-256", utf("FOX1|" + app + "|" + dev)));
    }

    public static String device(String raw) throws Exception {
        byte[] h = sha("SHA-256", utf("fox-geraet-roh|" + raw));
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < 11; i++) s.append(ABC.charAt(((h[2 * i] & 255) * 256 + (h[2 * i + 1] & 255)) % ABC.length()));
        s.append(ABC.charAt((sha("SHA-256", utf("fox-geraet|" + s))[0] & 255) % ABC.length()));
        return s.substring(0, 4) + "-" + s.substring(4, 8) + "-" + s.substring(8);
    }

    /** Hauptschlüssel aus dem Fox-Passwort. */
    public static BigInteger derive(String pw) throws Exception {
        byte[] seed = scrypt(utf(Normalizer.normalize(pw, Normalizer.Form.NFKC)), utf("fox-lizenz-v1"), 1 << 16, 8, 32);
        return num(sha("SHA-512", seed)).mod(N.subtract(BigInteger.ONE)).add(BigInteger.ONE);
    }

    public static String pub(BigInteger d) {
        BigInteger[] q = mul(d, G);
        byte[] o = new byte[33];
        o[0] = (byte) (q[1].testBit(0) ? 3 : 2);
        System.arraycopy(b32(q[0]), 0, o, 1, 32);
        return "FOXP" + b64(o);
    }

    public static String sign(BigInteger d, String app, String dev) throws Exception {
        SecureRandom rnd = new SecureRandom();
        while (true) {
            BigInteger k = new BigInteger(256, rnd);
            if (k.signum() == 0 || k.compareTo(N) >= 0) continue;
            BigInteger r = mul(k, G)[0].mod(N), s = k.modInverse(N).multiply(msg(app, dev).add(r.multiply(d))).mod(N);
            if (r.signum() == 0 || s.signum() == 0) continue;
            byte[] o = Arrays.copyOf(b32(r), 64);
            System.arraycopy(b32(s), 0, o, 32, 32);
            return "FOXL" + b64(o);
        }
    }

    public static boolean verify(String pub, String app, String dev, String key) {
        try {
            String k = key == null ? "" : key.replaceAll("\\s+", "");
            if (!k.startsWith("FOXL")) return false;
            byte[] b = Base64.getUrlDecoder().decode(k.substring(4));
            if (b.length != 64) return false;
            BigInteger r = num(Arrays.copyOf(b, 32)), s = num(Arrays.copyOfRange(b, 32, 64));
            if (r.signum() == 0 || s.signum() == 0 || r.compareTo(N) >= 0 || s.compareTo(N) >= 0) return false;
            BigInteger w = s.modInverse(N);
            BigInteger[] p = add(mul(msg(app, dev).multiply(w).mod(N), G), mul(r.multiply(w).mod(N), point(pub)));
            return p != null && p[0].mod(N).equals(r);
        } catch (Exception e) {
            return false;
        }
    }

    // ---------- scrypt (RFC 7914, p = 1); Android bringt es nicht mit ----------
    private static byte[] pbkdf2(byte[] pw, byte[] salt, int len) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(pw, "HmacSHA256"));
        byte[] out = new byte[len];
        for (int i = 1, pos = 0; pos < len; i++, pos += 32) {
            mac.update(salt);
            byte[] t = mac.doFinal(new byte[]{(byte) (i >>> 24), (byte) (i >>> 16), (byte) (i >>> 8), (byte) i});
            System.arraycopy(t, 0, out, pos, Math.min(32, len - pos));
        }
        return out;
    }

    static byte[] scrypt(byte[] pw, byte[] salt, int n, int r, int len) throws Exception {
        int w = 32 * r;
        byte[] b = pbkdf2(pw, salt, 128 * r);
        int[] x = new int[w], y = new int[w];
        for (int i = 0; i < w; i++) x[i] = (b[4 * i] & 255) | (b[4 * i + 1] & 255) << 8 | (b[4 * i + 2] & 255) << 16 | (b[4 * i + 3] & 255) << 24;
        int[][] v = new int[n][];
        for (int i = 0; i < n; i++) {
            v[i] = x.clone();
            mix(x, y, r);
        }
        for (int i = 0; i < n; i++) {
            int[] z = v[x[w - 16] & (n - 1)];
            for (int k = 0; k < w; k++) x[k] ^= z[k];
            mix(x, y, r);
        }
        for (int i = 0; i < w; i++) for (int k = 0; k < 4; k++) b[4 * i + k] = (byte) (x[i] >>> (8 * k));
        return pbkdf2(pw, b, len);
    }

    private static void mix(int[] b, int[] y, int r) {
        int[] x = Arrays.copyOfRange(b, (2 * r - 1) * 16, 2 * r * 16);
        for (int i = 0; i < 2 * r; i++) {
            for (int k = 0; k < 16; k++) x[k] ^= b[i * 16 + k];
            salsa(x);
            System.arraycopy(x, 0, y, (i / 2 + (i & 1) * r) * 16, 16);
        }
        System.arraycopy(y, 0, b, 0, y.length);
    }

    private static void q(int[] x, int a, int b, int c, int d) {
        x[b] ^= Integer.rotateLeft(x[a] + x[d], 7);
        x[c] ^= Integer.rotateLeft(x[b] + x[a], 9);
        x[d] ^= Integer.rotateLeft(x[c] + x[b], 13);
        x[a] ^= Integer.rotateLeft(x[d] + x[c], 18);
    }

    private static void salsa(int[] b) {
        int[] x = b.clone();
        for (int i = 0; i < 4; i++) {
            q(x, 0, 4, 8, 12); q(x, 5, 9, 13, 1); q(x, 10, 14, 2, 6); q(x, 15, 3, 7, 11);
            q(x, 0, 1, 2, 3); q(x, 5, 6, 7, 4); q(x, 10, 11, 8, 9); q(x, 15, 12, 13, 14);
        }
        for (int i = 0; i < 16; i++) b[i] += x[i];
    }
}
