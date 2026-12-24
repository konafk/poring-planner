"""The client tools' own logic, with no client: tools/client_find.py, tools/data_diff.py and tools/update_from_client.py."""
import os, struct, sys, unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tools"))
import client_find, data_diff, export_minimaps, update_from_client  # noqa: E402


class Find(unittest.TestCase):
    def test_around(self):
        self.assertEqual(client_find.around([3, 5], 1, 1, 20), [2, 3, 4, 5, 6])      # what two hits share shows once
        self.assertEqual(client_find.around([0, 9], 2, 3, 10), [0, 1, 2, 3, 7, 8, 9])

    def test_mentions(self):
        self.assertEqual(client_find.mentions(b"x" + struct.pack("<d", 15223), 15223), "n")
        self.assertEqual(client_find.mentions(b"id=15223;", 15223), "t")
        self.assertEqual(client_find.mentions(b"id=115223, 152230", 15223), "")      # inside a longer number


class Diff(unittest.TestCase):
    def test_tables(self):
        t = data_diff.tables('// x\nconst A={1:"a,2:b",\n7:[1]};\r\nconst B=[{"id":4}];\nconst M=[\n [1251,"Hatii",{lv:98}],\n [1252,"Garm"]\n].map(f);\n')
        self.assertEqual(t["A"], {"1": "a,2:b", "7": [1]}); self.assertEqual((t["B"], sorted(t["M"])), ([{"id": 4}], ["1251", "1252"]))
        self.assertIn('{lv:98}', t["M"]["1251"])

    def test_compare(self):
        self.assertEqual(data_diff.compare({"1": 1}, {"1": 1}), [])
        self.assertEqual(data_diff.compare({"1": 1, "2": 2}, {"2": 3, "4": 5}, "T"), [("T", {"4": 5}, {"1": 1}, {"2": (2, 3)})])
        # a list by its rows' ids, whatever their order
        self.assertEqual(data_diff.compare([{"id": 1, "n": "a"}, {"id": 2}], [{"id": 2}, {"id": 1, "n": "b"}], "L"),
                         [("L", {}, {}, {"1": ({"id": 1, "n": "a"}, {"id": 1, "n": "b"})})])
        # a table of tables, each on its own
        self.assertEqual(data_diff.compare({"gear": [{"id": 1}], "text": {"5": "x"}}, {"gear": [{"id": 1}, {"id": 3}], "text": {"5": "y"}}, "CLIENT"),
                         [("CLIENT.gear", {"3": {"id": 3}}, {}, {}), ("CLIENT.text", {}, {}, {"5": ("x", "y")})])

    def test_differs(self):
        self.assertEqual(data_diff.differs("a" * 60 + "X", "a" * 60 + "Y"), "…" + "a" * 25 + "X => …" + "a" * 25 + "Y")


class Update(unittest.TestCase):
    def test_order(self):
        steps, done, started, order = update_from_client.STEPS, set(), set(), []
        while (now := update_from_client.ready(steps, done, started)):
            order.append(now); started |= set(now); done |= set(now)
        self.assertEqual(started, set(steps))                                        # none waits for ever
        self.assertTrue(all(os.path.exists(os.path.join(update_from_client.HERE, f"export_{s}.py")) for s in steps))
        at = {s: i for i, l in enumerate(order) for s in l}
        self.assertTrue(at["navi"] < at["client"] < at["costumes"] < at["costume_sprites"] < at["look_frames"])

    def test_nothing_starts_early(self):
        steps = {"a": ((), ()), "b": (("a",), ()), "c": (("x",), ())}
        self.assertEqual(update_from_client.ready(steps, set(), {"a"}), ["c"])        # b waits for a; x isn't being run
        self.assertEqual(update_from_client.ready(steps, {"a"}, {"a", "c"}), ["b"])


class Des(unittest.TestCase):
    def test_block(self):
        """The lookup version against the plain one: permute, substitute, permute."""
        import random
        m, rnd = export_minimaps, random.Random(3)

        def slow(b):
            b = m.permute(b, m.IP_T)
            e = [((b[7] << 5) | (b[4] >> 3)) & 0x3f, ((b[4] << 1) | (b[5] >> 7)) & 0x3f, ((b[4] << 5) | (b[5] >> 3)) & 0x3f,
                 ((b[5] << 1) | (b[6] >> 7)) & 0x3f, ((b[5] << 5) | (b[6] >> 3)) & 0x3f, ((b[6] << 1) | (b[7] >> 7)) & 0x3f,
                 ((b[6] << 5) | (b[7] >> 3)) & 0x3f, ((b[7] << 1) | (b[4] >> 7)) & 0x3f]
            s = bytes((m.S_T[i][e[i * 2]] & 0xf0) | (m.S_T[i][e[i * 2 + 1]] & 0x0f) for i in range(4)) + bytes(4)
            t = m.permute(s, m.TP_T, 0, 4)
            for i in range(4):
                b[i] ^= t[i + 4]
            return m.permute(b, m.FP_T)

        for _ in range(300):
            b = rnd.randbytes(8)
            self.assertEqual(m.des_block(b), bytes(slow(b)))


if __name__ == "__main__":
    unittest.main()
