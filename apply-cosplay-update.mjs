// Run from the project ROOT:  node apply-cosplay-update.mjs
// Hooks the cosplay update into 3 existing files. Safe to run twice.
import fs from "node:fs";

let changed = 0, skipped = 0, failed = 0;

function patch(file, steps) {
  if (!fs.existsSync(file)) { console.log(`✗ ${file} not found - are you in the project root?`); failed++; return; }
  const raw = fs.readFileSync(file, "utf8");
  const nl = raw.includes("\r\n") ? "\r\n" : "\n";
  let s = raw.replace(/\r\n/g, "\n");
  let touched = false;
  for (const { done, find, replace } of steps) {
    if (s.includes(done)) { skipped++; continue; }
    if (!s.includes(find)) { console.log(`✗ ${file}: couldn't find:\n    ${find.split("\n")[0].trim()}`); failed++; continue; }
    s = s.replace(find, replace); touched = true; changed++;
  }
  if (touched) { fs.writeFileSync(file, s.replace(/\n/g, nl), "utf8"); console.log(`✓ patched ${file}`); }
  else console.log(`• ${file} already up to date`);
}

patch("server/OtakusDomainAPI/Data/AppDbContext.cs", [
  { done: "CosplayConfigs =>",
    find: "public DbSet<CosplayVote> CosplayVotes => Set<CosplayVote>();\n",
    replace: "public DbSet<CosplayVote> CosplayVotes => Set<CosplayVote>();\npublic DbSet<CosplayConfig> CosplayConfigs => Set<CosplayConfig>();\n" },
]);

patch("client/src/pages/interpool/Admin.tsx", [
  { done: "<CosplayManager isAdmin />", find: "<CosplayManager />", replace: "<CosplayManager isAdmin />" },
]);

patch("client/src/pages/interpool/ModeratorDashboard.tsx", [
  { done: "import CosplayManager", find: 'import RecruitmentQueue from "../../components/admin/RecruitmentQueue";\n',
    replace: 'import RecruitmentQueue from "../../components/admin/RecruitmentQueue";\nimport CosplayManager from "../../components/admin/CosplayManager";\n' },
  { done: '| "cosplay">', find: '"trials" | "recruits">', replace: '"trials" | "recruits" | "cosplay">' },
  { done: 'setActiveTab("cosplay")', find: "            🎬 Casting Auditions\n          </button>\n",
    replace: `            🎬 Casting Auditions
          </button>
          <button
            onClick={() => setActiveTab("cosplay")}
            className={\`px-5 py-2.5 uppercase font-black text-xs border-2 border-black transition-all cursor-pointer \${
              activeTab === "cosplay" ? "bg-black text-white shadow-[4px_4px_0px_#000]" : "bg-white text-black hover:bg-zinc-200"
            }\`}
          >
            🎭 Cosplay
          </button>
` },
  { done: "<CosplayManager isAdmin", find: '        {activeTab === "recruits" && <RecruitmentQueue />}\n',
    replace: '        {activeTab === "recruits" && <RecruitmentQueue />}\n        {activeTab === "cosplay" && <CosplayManager isAdmin={userProfile?.role?.toLowerCase() === "admin"} />}\n' },
]);

console.log(`\nDone. ${changed} edits applied, ${skipped} already present, ${failed} problems.`);
process.exit(failed ? 1 : 0);
