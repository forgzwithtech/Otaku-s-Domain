// Run from the project ROOT (the folder that contains /client and /server):  node apply-cosplay.mjs
// Adds the cosplay hooks into your existing files. Safe to run twice (it skips anything already applied).
import fs from "node:fs";

let changed = 0, skipped = 0, failed = 0;

function patch(file, steps) {
  if (!fs.existsSync(file)) { console.log(`✗ ${file} not found - are you in the project root?`); failed++; return; }
  const raw = fs.readFileSync(file, "utf8");
  const nl = raw.includes("\r\n") ? "\r\n" : "\n";
  let s = raw.replace(/\r\n/g, "\n");
  let touched = false;
  for (const { done, find, replace, all } of steps) {
    if (s.includes(done)) { skipped++; continue; }
    if (!s.includes(find)) { console.log(`✗ ${file}: couldn't find anchor:\n    ${find.split("\n")[0].trim()}\n  -> add that part by hand (see the guide)`); failed++; continue; }
    s = all ? s.split(find).join(replace) : s.replace(find, replace);
    touched = true; changed++;
  }
  if (touched) { fs.writeFileSync(file, s.replace(/\n/g, nl), "utf8"); console.log(`✓ patched ${file}`); }
  else console.log(`• ${file} already up to date`);
}

patch("server/OtakusDomainAPI/Data/AppDbContext.cs", [
  { done: "CosplayEntries =>",
    find: "public DbSet<UserNotification> UserNotifications => Set<UserNotification>();\n",
    replace: "public DbSet<UserNotification> UserNotifications => Set<UserNotification>();\npublic DbSet<CosplayEntry> CosplayEntries => Set<CosplayEntry>();\npublic DbSet<CosplayVote> CosplayVotes => Set<CosplayVote>();\n" },
  { done: "Entity<CosplayEntry>",
    find: "        modelBuilder.Entity<StoreOrder>()\n            .Property(o => o.OrderStatus)\n            .HasConversion<string>();\n",
    replace: `        modelBuilder.Entity<StoreOrder>()
            .Property(o => o.OrderStatus)
            .HasConversion<string>();

        modelBuilder.Entity<CosplayEntry>(entity =>
        {
            entity.HasIndex(e => e.UserId).IsUnique(); // one entry per account
            entity.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasMany(e => e.Votes).WithOne(v => v.Entry).HasForeignKey(v => v.EntryId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CosplayVote>(entity =>
        {
            entity.HasIndex(v => v.VoterId).IsUnique(); // one vote per account
            entity.HasIndex(v => v.EntryId);
        });
` },
]);

patch("client/src/App.tsx", [
  { done: "import Cosplay from", find: "import Events from './pages/Events';\n", replace: "import Events from './pages/Events';\nimport Cosplay from './pages/Cosplay';\n" },
  { done: 'path="/cosplay"', find: '              <Route path="/events" element={<Events />} />\n',
    replace: '              <Route path="/events" element={<Events />} />\n              <Route path="/cosplay" element={<Cosplay guild={guild} />} />\n' },
]);

patch("client/src/components/Navbar.tsx", [
  { done: "'Events', 'Cosplay', 'Store'", find: "['Vault', 'Forum', 'Events', 'Store']", replace: "['Vault', 'Forum', 'Events', 'Cosplay', 'Store']", all: true },
]);

patch("client/src/pages/Home.tsx", [
  { done: "import CosplayHomeBanner", find: "import Hero from '../components/Hero';\n", replace: "import Hero from '../components/Hero';\nimport CosplayHomeBanner from '../components/cosplay/CosplayHomeBanner';\n" },
  { done: "<CosplayHomeBanner />", find: "      <Hero guild={activeTheme} />\n", replace: "      <Hero guild={activeTheme} />\n\n      <CosplayHomeBanner />\n" },
]);

patch("client/src/pages/Dashboard.tsx", [
  { done: "import MyCosplayCard", find: "import GuildInvites from '../components/GuildInvites';\n", replace: "import GuildInvites from '../components/GuildInvites';\nimport MyCosplayCard from '../components/cosplay/MyCosplayCard';\n" },
  { done: "<MyCosplayCard", find: "        <GuildInvites />\n      </div>\n", replace: "        <MyCosplayCard userId={profile.id} />\n\n        <GuildInvites />\n      </div>\n" },
]);

patch("client/src/pages/interpool/Admin.tsx", [
  { done: "import CosplayManager", find: 'import StoreManager from "../../components/admin/StoreManager";\n', replace: 'import StoreManager from "../../components/admin/StoreManager";\nimport CosplayManager from "../../components/admin/CosplayManager";\n' },
  { done: '| "cosplay">', find: '"sponsors" | "recruits">', replace: '"sponsors" | "recruits" | "cosplay">' },
  { done: 'setActiveTab("cosplay")', find: "            🎬 Casting Queue\n          </button>\n",
    replace: `            🎬 Casting Queue
          </button>
          <button
            onClick={() => setActiveTab("cosplay")}
            className={\`px-6 py-2.5 uppercase font-black text-sm border-2 border-black transition-all \${
              activeTab === "cosplay" ? "bg-black text-white shadow-[4px_4px_0px_#000]" : "bg-white text-black hover:bg-zinc-200"
            }\`}
            style={{ fontFamily: F_DISPLAY }}
          >
            🎭 Cosplay
          </button>
` },
  { done: "<CosplayManager />", find: '        {activeTab === "recruits" && <RecruitmentQueue />}\n', replace: '        {activeTab === "recruits" && <RecruitmentQueue />}\n        {activeTab === "cosplay" && <CosplayManager />}\n' },
]);

console.log(`\nDone. ${changed} edits applied, ${skipped} already present, ${failed} problems.`);
process.exit(failed ? 1 : 0);
