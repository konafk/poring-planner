"""The data exporters' own logic, with no site and no client: tools/export_prontera.py and tools/export_client.py."""
import contextlib, io, os, sys, unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tools"))
import export_client, export_prontera  # noqa: E402

ROW = [20, None, None, 800, 200, 300, 1500, "Success Chance: 20%"]


class SkillDamage(unittest.TestCase):
    def test_fills_blanks_only(self):
        fill = export_prontera.fill_damage
        self.assertEqual(fill("turn-undead", [ROW], None), ([[20, 30, *ROW[2:]]], None))
        self.assertEqual(fill("guillotine-fist", [ROW], None), ([ROW], "(8 + floor(max_sp / 10)) * 100"))
        self.assertEqual(fill("meteor-storm", [[20, 150, *ROW[2:]]], "150 + int"), ([[20, 150, *ROW[2:]]], "150 + int"))   # the site's own wins
        self.assertEqual(fill("bash", [ROW], None), ([ROW], None))

    def test_file_has_them(self):
        """data/skills.js as the exporter would write it: each skill in DAMAGE_FIX has its damage."""
        skills = {s["slug"]: s for trees in export_client.skill_trees().values() for t in trees for s in t["skills"]}
        for slug, fix in export_prontera.DAMAGE_FIX.items():
            s = skills[slug]
            self.assertEqual(export_prontera.fill_damage(slug, s["lv"], s.get("f")), (s["lv"], s.get("f")), slug)


class SkillIcons(unittest.TestCase):
    class Grf:
        """A client with only these files."""
        def __init__(self, *names): self.names = names
        def has(self, n): return n in self.names
        def read(self, n): return {}[n]

    def test_missing_tables(self):
        for grf in (self.Grf(), self.Grf(export_client.SKILL_TABLES[1])):
            with contextlib.redirect_stdout(io.StringIO()) as out:
                self.assertEqual(export_client.skill_pictures(grf, {"bash": "Bash"}, keep=True), {})
            self.assertIn("skillid.lub", out.getvalue())
            with self.assertRaises(KeyError):                                        # nothing to keep: stops, not an empty sheet
                export_client.skill_pictures(grf, {"bash": "Bash"})


if __name__ == "__main__":
    unittest.main()
