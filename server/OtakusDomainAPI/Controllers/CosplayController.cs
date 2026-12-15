using System.Globalization;
using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using OtakusDomainAPI.Data;
using OtakusDomainAPI.Enums;
using OtakusDomainAPI.Models;

namespace OtakusDomainAPI.Controllers;

public class CosplayEntryRequest
{
    public string FullName { get; set; } = string.Empty;
    public string? StageName { get; set; }
    public string Gender { get; set; } = string.Empty;
    public string CharacterName { get; set; } = string.Empty;
    public string SeriesName { get; set; } = string.Empty;
    public string BuildType { get; set; } = "Handmade";
    public string? Bio { get; set; }
    public string WhatsApp { get; set; } = string.Empty;
    public string? Instagram { get; set; }
    public string? ReferenceImageUrl { get; set; }
    public string PerformancePhotoUrl { get; set; } = string.Empty;
    public List<string> GalleryImageUrls { get; set; } = new();
    public bool AcceptedRules { get; set; }
}

public class CosplayPhotoRequest
{
    public string PerformancePhotoUrl { get; set; } = string.Empty;
}

public class CosplaySettingsRequest
{
    public DateTime? RegistrationClosesUtc { get; set; }
    public DateTime? VotingOpensUtc { get; set; }
    public DateTime? VotingClosesUtc { get; set; }
    public bool ResetToDefaults { get; set; }
}

public class CosplayWinnerRequest
{
    public int? EntryId { get; set; }      // null = use the entry with the most votes
    public string? Headline { get; set; }  // e.g. "2026 Anime Fest Winner"
    public bool Publish { get; set; } = true;
}

[ApiController]
[Route("api/[controller]")]
public class CosplayController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IConfiguration _config;

    private static readonly string[] AllowedGenders = { "Male", "Female", "NonBinary", "Other", "PreferNotToSay" };
    private static readonly string[] AllowedBuilds = { "Handmade", "Mixed", "Bought" };

    public CosplayController(AppDbContext context, IConfiguration config)
    {
        _context = context;
        _config = config;
    }

    // ---------------------------------------------------------------------
    // TIMELINE
    // Default schedule (UTC; Nigeria is WAT = UTC+1):
    //   Registration closes : 19 Dec 2026, 2:45 PM WAT = 13:45 UTC
    //   Voting opens        : 19 Dec 2026, 3:00 PM WAT = 14:00 UTC
    //   Voting closes       : 20 Dec 2026, 12:00 AM WAT = 23:00 UTC (19 Dec)
    // Admins can override all three from Admin > Cosplay (stored in CosplayConfigs).
    // ---------------------------------------------------------------------
    private DateTime ReadUtc(string key, DateTime fallback)
    {
        var raw = _config[key];
        if (!string.IsNullOrWhiteSpace(raw) &&
            DateTime.TryParse(raw, CultureInfo.InvariantCulture,
                DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out var parsed))
        {
            return DateTime.SpecifyKind(parsed, DateTimeKind.Utc);
        }
        return DateTime.SpecifyKind(fallback, DateTimeKind.Utc);
    }

    private DateTime DefaultRegistrationCloses => ReadUtc("Cosplay:RegistrationClosesUtc", new DateTime(2026, 12, 19, 13, 45, 0));
    private DateTime DefaultVotingOpens => ReadUtc("Cosplay:VotingOpensUtc", new DateTime(2026, 12, 19, 14, 0, 0));
    private DateTime DefaultVotingCloses => ReadUtc("Cosplay:VotingClosesUtc", new DateTime(2026, 12, 19, 23, 0, 0));

    private static DateTime? AsUtc(DateTime? d) => d == null ? null : DateTime.SpecifyKind(d.Value, DateTimeKind.Utc);

    private sealed record Timeline(string Phase, DateTime RegClose, DateTime VoteOpen, DateTime VoteClose, CosplayConfig Cfg);

    private async Task<Timeline> TimelineAsync()
    {
        CosplayConfig cfg;
        try
        {
            cfg = await _context.CosplayConfigs.AsNoTracking().FirstOrDefaultAsync(c => c.Id == 1) ?? new CosplayConfig();
        }
        catch (Exception ex)
        {
            // e.g. the CosplayConfigs table is missing: fall back to the default schedule instead of a 500
            Console.WriteLine($"[Cosplay] Could not read CosplayConfigs: {ex.Message}");
            cfg = new CosplayConfig();
        }
        var reg = AsUtc(cfg.RegistrationClosesUtc) ?? DefaultRegistrationCloses;
        var open = AsUtc(cfg.VotingOpensUtc) ?? DefaultVotingOpens;
        var close = AsUtc(cfg.VotingClosesUtc) ?? DefaultVotingCloses;
        var now = DateTime.UtcNow;

        string phase =
            now < reg ? "registration" :
            now < open ? "intermission" :
            now < close ? "voting" : "closed";

        return new Timeline(phase, reg, open, close, cfg);
    }

    private async Task<string> PhaseNowAsync() => (await TimelineAsync()).Phase;

    private async Task<object?> BuildWinnerAsync(CosplayConfig cfg)
    {
        if (!cfg.WinnerPublished || cfg.WinnerEntryId == null) return null;

        var e = await _context.CosplayEntries.AsNoTracking().FirstOrDefaultAsync(x => x.Id == cfg.WinnerEntryId.Value);
        if (e == null) return null;

        var votes = await _context.CosplayVotes.CountAsync(v => v.EntryId == e.Id);
        return new
        {
            headline = string.IsNullOrWhiteSpace(cfg.WinnerHeadline) ? "2026 Anime Fest Winner" : cfg.WinnerHeadline,
            entryId = e.Id,
            name = string.IsNullOrWhiteSpace(e.StageName) ? e.FullName : e.StageName, // taken from the registration
            characterName = e.CharacterName,
            seriesName = e.SeriesName,
            photoUrl = e.PerformancePhotoUrl,
            referenceImageUrl = e.ReferenceImageUrl,
            voteCount = votes,
            announcedAtUtc = AsUtc(cfg.WinnerPublishedAt)
        };
    }

    private async Task<bool> IsStrictAdminAsync()
    {
        var id = GetCurrentUserId();
        if (id == null) return false;
        var user = await _context.UserProfiles.FindAsync(id.Value);
        return user != null && user.Role == UserRole.Admin;
    }

    private Guid? GetCurrentUserId()
    {
        var sub = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(sub, out var id) ? id : null;
    }

    private async Task<bool> IsAdminOrModAsync()
    {
        var id = GetCurrentUserId();
        if (id == null) return false;
        var user = await _context.UserProfiles.FindAsync(id.Value);
        return user != null && (user.Role == UserRole.Admin || user.Role == UserRole.Moderator);
    }

    // Only accept images that live in OUR Supabase bucket, inside the user's own folder.
    private bool IsOwnedImageUrl(string? url, Guid userId)
    {
        if (string.IsNullOrWhiteSpace(url)) return false;
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri)) return false;
        if (uri.Scheme != Uri.UriSchemeHttps) return false;

        var issuer = _config["Supabase:Issuer"];
        if (!string.IsNullOrWhiteSpace(issuer) && Uri.TryCreate(issuer, UriKind.Absolute, out var issuerUri))
        {
            if (!string.Equals(uri.Host, issuerUri.Host, StringComparison.OrdinalIgnoreCase)) return false;
        }

        return uri.AbsolutePath.StartsWith(
            $"/storage/v1/object/public/cosplay-entries/{userId}/", StringComparison.OrdinalIgnoreCase);
    }

    private string? Validate(CosplayEntryRequest r, Guid userId)
    {
        if (string.IsNullOrWhiteSpace(r.FullName) || r.FullName.Trim().Length < 2) return "Enter your full name.";
        if (r.FullName.Length > 100) return "Name is too long.";
        if (!AllowedGenders.Contains(r.Gender)) return "Pick a gender option.";
        if (string.IsNullOrWhiteSpace(r.CharacterName)) return "Which character are you cosplaying?";
        if (string.IsNullOrWhiteSpace(r.SeriesName)) return "Which anime / game / series is the character from?";
        if (!AllowedBuilds.Contains(r.BuildType)) return "Pick a build type.";
        if (r.Bio != null && r.Bio.Length > 600) return "Bio must be 600 characters or less.";
        var digits = new string((r.WhatsApp ?? "").Where(char.IsDigit).ToArray());
        if (digits.Length < 7 || digits.Length > 15) return "Enter a valid WhatsApp number so organisers can reach you.";
        if (!r.AcceptedRules) return "You must accept the contest rules.";
        if (!IsOwnedImageUrl(r.PerformancePhotoUrl, userId)) return "Upload a photo of you in your cosplay.";
        if (!string.IsNullOrWhiteSpace(r.ReferenceImageUrl) && !IsOwnedImageUrl(r.ReferenceImageUrl, userId))
            return "Invalid character reference image.";
        if (r.GalleryImageUrls == null) r.GalleryImageUrls = new();
        if (r.GalleryImageUrls.Count > 4) return "You can add up to 4 extra photos.";
        if (r.GalleryImageUrls.Any(u => !IsOwnedImageUrl(u, userId))) return "Invalid gallery image.";
        return null;
    }

    private static void Apply(CosplayEntry e, CosplayEntryRequest r)
    {
        e.FullName = r.FullName.Trim();
        e.StageName = string.IsNullOrWhiteSpace(r.StageName) ? null : r.StageName.Trim();
        e.Gender = r.Gender;
        e.CharacterName = r.CharacterName.Trim();
        e.SeriesName = r.SeriesName.Trim();
        e.BuildType = r.BuildType;
        e.Bio = string.IsNullOrWhiteSpace(r.Bio) ? null : r.Bio.Trim();
        e.WhatsApp = r.WhatsApp.Trim();
        e.Instagram = string.IsNullOrWhiteSpace(r.Instagram) ? null : r.Instagram.Trim().TrimStart('@');
        e.ReferenceImageUrl = string.IsNullOrWhiteSpace(r.ReferenceImageUrl) ? null : r.ReferenceImageUrl;
        e.PerformancePhotoUrl = r.PerformancePhotoUrl;
        e.GalleryImagesJson = JsonSerializer.Serialize(r.GalleryImageUrls ?? new List<string>());
        e.AcceptedRules = r.AcceptedRules;
        e.UpdatedAt = DateTime.UtcNow;
    }

    private static List<string> ParseGallery(string? json)
    {
        try { return JsonSerializer.Deserialize<List<string>>(json ?? "[]") ?? new(); }
        catch { return new(); }
    }

    // =====================================================================
    // PUBLIC
    // =====================================================================
    [HttpGet("status")]
    public async Task<IActionResult> GetStatus()
    {
        var t = await TimelineAsync();
        var entries = await _context.CosplayEntries.CountAsync(e => !e.IsHidden);
        var votes = await _context.CosplayVotes.CountAsync();
        return Ok(new
        {
            phase = t.Phase,
            registrationClosesUtc = t.RegClose,
            votingOpensUtc = t.VoteOpen,
            votingClosesUtc = t.VoteClose,
            serverNowUtc = DateTime.UtcNow,
            totalEntries = entries,
            totalVotes = votes,
            winner = await BuildWinnerAsync(t.Cfg)
        });
    }

    [HttpGet("entries")]
    public async Task<IActionResult> GetEntries()
    {
        var me = GetCurrentUserId();

        var rows = await _context.CosplayEntries
            .AsNoTracking()
            .Where(e => !e.IsHidden)
            .OrderBy(e => e.Id)
            .Select(e => new
            {
                Entry = e,
                Votes = e.Votes.Count,
                Faction = e.User != null ? (GuildFaction?)e.User.Faction : null,
                Avatar = e.User != null ? e.User.AvatarUrl : null
            })
            .ToListAsync();

        int? myVote = null;
        if (me != null)
        {
            myVote = await _context.CosplayVotes
                .Where(v => v.VoterId == me.Value)
                .Select(v => (int?)v.EntryId)
                .FirstOrDefaultAsync();
        }

        var list = rows.Select(r => new
        {
            id = r.Entry.Id,
            name = string.IsNullOrWhiteSpace(r.Entry.StageName) ? r.Entry.FullName : r.Entry.StageName,
            gender = r.Entry.Gender,
            characterName = r.Entry.CharacterName,
            seriesName = r.Entry.SeriesName,
            buildType = r.Entry.BuildType,
            bio = r.Entry.Bio,
            instagram = r.Entry.Instagram,
            referenceImageUrl = r.Entry.ReferenceImageUrl,
            performancePhotoUrl = r.Entry.PerformancePhotoUrl,
            galleryImageUrls = ParseGallery(r.Entry.GalleryImagesJson),
            faction = (r.Faction ?? GuildFaction.None).ToString(),
            avatarUrl = r.Avatar,
            voteCount = r.Votes,
            isMine = me != null && r.Entry.UserId == me.Value
        });

        return Ok(new { phase = await PhaseNowAsync(), myVoteEntryId = myVote, entries = list });
    }

    // =====================================================================
    // CONTESTANT
    // =====================================================================
    [Authorize]
    [HttpGet("my-entry")]
    public async Task<IActionResult> GetMyEntry()
    {
        var me = GetCurrentUserId();
        if (me == null) return Unauthorized();

        var e = await _context.CosplayEntries.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == me.Value);
        if (e == null) return Ok(new { entry = (object?)null, phase = await PhaseNowAsync() });

        var votes = await _context.CosplayVotes.CountAsync(v => v.EntryId == e.Id);
        return Ok(new
        {
            phase = await PhaseNowAsync(),
            entry = new
            {
                e.Id,
                e.FullName,
                e.StageName,
                e.Gender,
                e.CharacterName,
                e.SeriesName,
                e.BuildType,
                e.Bio,
                e.WhatsApp,
                e.Instagram,
                e.ReferenceImageUrl,
                e.PerformancePhotoUrl,
                GalleryImageUrls = ParseGallery(e.GalleryImagesJson),
                e.AcceptedRules,
                e.IsHidden,
                VoteCount = votes,
                e.CreatedAt,
                e.UpdatedAt
            }
        });
    }

    [Authorize]
    [HttpPost("register")]
    public async Task<IActionResult> Register([FromBody] CosplayEntryRequest req)
    {
        var me = GetCurrentUserId();
        if (me == null) return Unauthorized();

        if (await PhaseNowAsync() != "registration")
            return BadRequest(new { message = "Registration is closed." });

        if (!await _context.UserProfiles.AnyAsync(u => u.Id == me.Value))
            return BadRequest(new { message = "Finish setting up your profile first." });

        if (await _context.CosplayEntries.AnyAsync(e => e.UserId == me.Value))
            return Conflict(new { message = "You already have an entry. Edit it from your profile." });

        var error = Validate(req, me.Value);
        if (error != null) return BadRequest(new { message = error });

        var entry = new CosplayEntry { UserId = me.Value };
        Apply(entry, req);
        _context.CosplayEntries.Add(entry);

        try { await _context.SaveChangesAsync(); }
        catch (DbUpdateException)
        {
            return Conflict(new { message = "You already have an entry." });
        }

        return Ok(new { message = "You're in! See you on stage.", id = entry.Id });
    }

    [Authorize]
    [HttpPut("my-entry")]
    public async Task<IActionResult> UpdateMyEntry([FromBody] CosplayEntryRequest req)
    {
        var me = GetCurrentUserId();
        if (me == null) return Unauthorized();

        if (await PhaseNowAsync() != "registration")
            return BadRequest(new { message = "Entries are locked now that registration has closed." });

        var entry = await _context.CosplayEntries.FirstOrDefaultAsync(e => e.UserId == me.Value);
        if (entry == null) return NotFound(new { message = "You have no entry yet." });

        var error = Validate(req, me.Value);
        if (error != null) return BadRequest(new { message = error });

        Apply(entry, req);
        await _context.SaveChangesAsync();
        return Ok(new { message = "Entry updated." });
    }

    // Quick swap of the "you in the cosplay" photo from the profile page
    [Authorize]
    [HttpPatch("my-entry/photo")]
    public async Task<IActionResult> UpdateMyPhoto([FromBody] CosplayPhotoRequest req)
    {
        var me = GetCurrentUserId();
        if (me == null) return Unauthorized();

        if (await PhaseNowAsync() != "registration")
            return BadRequest(new { message = "Entries are locked now that registration has closed." });

        var entry = await _context.CosplayEntries.FirstOrDefaultAsync(e => e.UserId == me.Value);
        if (entry == null) return NotFound(new { message = "You have no entry yet." });

        if (!IsOwnedImageUrl(req.PerformancePhotoUrl, me.Value))
            return BadRequest(new { message = "Invalid image." });

        entry.PerformancePhotoUrl = req.PerformancePhotoUrl;
        entry.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return Ok(new { message = "Photo updated.", performancePhotoUrl = entry.PerformancePhotoUrl });
    }

    [Authorize]
    [HttpDelete("my-entry")]
    public async Task<IActionResult> WithdrawMyEntry()
    {
        var me = GetCurrentUserId();
        if (me == null) return Unauthorized();

        if (await PhaseNowAsync() != "registration")
            return BadRequest(new { message = "You can't withdraw after registration closes. Contact the organisers." });

        var entry = await _context.CosplayEntries.FirstOrDefaultAsync(e => e.UserId == me.Value);
        if (entry == null) return NotFound(new { message = "You have no entry." });

        _context.CosplayEntries.Remove(entry);
        await _context.SaveChangesAsync();
        return Ok(new { message = "Entry withdrawn." });
    }

    // =====================================================================
    // VOTING (one vote per account, changeable while voting is open)
    // =====================================================================
    [Authorize]
    [HttpPost("vote/{entryId:int}")]
    public async Task<IActionResult> Vote(int entryId)
    {
        var me = GetCurrentUserId();
        if (me == null) return Unauthorized();

        var phase = await PhaseNowAsync();
        if (phase == "registration" || phase == "intermission")
            return BadRequest(new { message = "Voting hasn't opened yet." });
        if (phase == "closed")
            return BadRequest(new { message = "Voting has closed." });

        if (!await _context.UserProfiles.AnyAsync(u => u.Id == me.Value))
            return BadRequest(new { message = "Finish setting up your profile to vote." });

        var entry = await _context.CosplayEntries.FirstOrDefaultAsync(e => e.Id == entryId && !e.IsHidden);
        if (entry == null) return NotFound(new { message = "Entry not found." });

        if (entry.UserId == me.Value)
            return BadRequest(new { message = "You can't vote for yourself." });

        var existing = await _context.CosplayVotes.FirstOrDefaultAsync(v => v.VoterId == me.Value);
        if (existing != null)
        {
            if (existing.EntryId == entryId)
                return Ok(new { message = "Already your pick.", entryId });
            existing.EntryId = entryId;
            existing.CreatedAt = DateTime.UtcNow;
        }
        else
        {
            _context.CosplayVotes.Add(new CosplayVote { EntryId = entryId, VoterId = me.Value });
        }

        try { await _context.SaveChangesAsync(); }
        catch (DbUpdateException)
        {
            return Conflict(new { message = "Vote conflict, try again." });
        }

        return Ok(new { message = "Vote locked in!", entryId });
    }

    [Authorize]
    [HttpDelete("vote")]
    public async Task<IActionResult> RemoveVote()
    {
        var me = GetCurrentUserId();
        if (me == null) return Unauthorized();

        if (await PhaseNowAsync() != "voting")
            return BadRequest(new { message = "Voting isn't open." });

        var existing = await _context.CosplayVotes.FirstOrDefaultAsync(v => v.VoterId == me.Value);
        if (existing == null) return Ok(new { message = "No vote to remove." });

        _context.CosplayVotes.Remove(existing);
        await _context.SaveChangesAsync();
        return Ok(new { message = "Vote removed." });
    }

    // =====================================================================
    // STAFF (Admin / Moderator)
    // =====================================================================
    [Authorize]
    [HttpGet("admin/entries")]
    public async Task<IActionResult> AdminEntries()
    {
        if (!await IsAdminOrModAsync()) return Forbid();

        var rows = await _context.CosplayEntries
            .AsNoTracking()
            .OrderByDescending(e => e.Votes.Count)
            .ThenBy(e => e.Id)
            .Select(e => new
            {
                e.Id,
                e.FullName,
                e.StageName,
                e.Gender,
                e.CharacterName,
                e.SeriesName,
                e.BuildType,
                e.WhatsApp,
                e.Instagram,
                e.PerformancePhotoUrl,
                e.IsHidden,
                e.CreatedAt,
                Email = e.User != null ? e.User.Email : "",
                Votes = e.Votes.Count
            })
            .ToListAsync();

        return Ok(new { phase = await PhaseNowAsync(), entries = rows });
    }

    [Authorize]
    [HttpPost("admin/entries/{id:int}/toggle-hidden")]
    public async Task<IActionResult> ToggleHidden(int id)
    {
        if (!await IsAdminOrModAsync()) return Forbid();

        var entry = await _context.CosplayEntries.FindAsync(id);
        if (entry == null) return NotFound();

        entry.IsHidden = !entry.IsHidden;
        await _context.SaveChangesAsync();
        return Ok(new { id, isHidden = entry.IsHidden });
    }

    // ---- schedule + winner (ADMIN ONLY to change, staff can read) ----
    [Authorize]
    [HttpGet("admin/settings")]
    public async Task<IActionResult> GetSettings()
    {
        if (!await IsAdminOrModAsync()) return Forbid();
        var t = await TimelineAsync();

        var top = await _context.CosplayEntries.AsNoTracking()
            .Where(e => !e.IsHidden)
            .OrderByDescending(e => e.Votes.Count).ThenBy(e => e.Id)
            .Select(e => new { e.Id, e.StageName, e.FullName, e.CharacterName, Votes = e.Votes.Count })
            .FirstOrDefaultAsync();

        return Ok(new
        {
            phase = t.Phase,
            serverNowUtc = DateTime.UtcNow,
            registrationClosesUtc = t.RegClose,
            votingOpensUtc = t.VoteOpen,
            votingClosesUtc = t.VoteClose,
            usingCustomSchedule = t.Cfg.RegistrationClosesUtc != null || t.Cfg.VotingOpensUtc != null || t.Cfg.VotingClosesUtc != null,
            winnerEntryId = t.Cfg.WinnerEntryId,
            winnerHeadline = t.Cfg.WinnerHeadline,
            winnerPublished = t.Cfg.WinnerPublished,
            topEntry = top == null ? null : new
            {
                id = top.Id,
                name = string.IsNullOrWhiteSpace(top.StageName) ? top.FullName : top.StageName,
                characterName = top.CharacterName,
                votes = top.Votes
            }
        });
    }

    [Authorize]
    [HttpPut("admin/settings")]
    public async Task<IActionResult> SaveSettings([FromBody] CosplaySettingsRequest req)
    {
        if (!await IsStrictAdminAsync()) return Forbid();

        var cfg = await _context.CosplayConfigs.FirstOrDefaultAsync(c => c.Id == 1);
        if (cfg == null) { cfg = new CosplayConfig(); _context.CosplayConfigs.Add(cfg); }

        if (req.ResetToDefaults)
        {
            cfg.RegistrationClosesUtc = null;
            cfg.VotingOpensUtc = null;
            cfg.VotingClosesUtc = null;
        }
        else
        {
            if (req.RegistrationClosesUtc == null || req.VotingOpensUtc == null || req.VotingClosesUtc == null)
                return BadRequest(new { message = "Fill in all three times." });

            var reg = req.RegistrationClosesUtc.Value.ToUniversalTime();
            var open = req.VotingOpensUtc.Value.ToUniversalTime();
            var close = req.VotingClosesUtc.Value.ToUniversalTime();

            if (open < reg) return BadRequest(new { message = "Voting can't open before registration closes." });
            if (close <= open) return BadRequest(new { message = "Voting must close after it opens." });

            cfg.RegistrationClosesUtc = DateTime.SpecifyKind(reg, DateTimeKind.Utc);
            cfg.VotingOpensUtc = DateTime.SpecifyKind(open, DateTimeKind.Utc);
            cfg.VotingClosesUtc = DateTime.SpecifyKind(close, DateTimeKind.Utc);
        }

        cfg.UpdatedAt = DateTime.UtcNow;
        try { await _context.SaveChangesAsync(); }
        catch (DbUpdateException ex)
        {
            Console.WriteLine($"[Cosplay] Saving schedule failed: {ex.InnerException?.Message ?? ex.Message}");
            return StatusCode(500, new { message = "Could not save the schedule (database error). Check the server logs." });
        }
        return Ok(new { message = req.ResetToDefaults ? "Schedule reset to defaults." : "Schedule saved." });
    }

    [Authorize]
    [HttpPut("admin/winner")]
    public async Task<IActionResult> SaveWinner([FromBody] CosplayWinnerRequest req)
    {
        if (!await IsStrictAdminAsync()) return Forbid();

        int? entryId = req.EntryId;
        if (entryId == null)
        {
            var top = await _context.CosplayEntries.AsNoTracking()
                .Where(e => !e.IsHidden && e.Votes.Any())
                .OrderByDescending(e => e.Votes.Count).ThenBy(e => e.Id)
                .Select(e => (int?)e.Id)
                .FirstOrDefaultAsync();
            if (top == null) return BadRequest(new { message = "No votes yet, so there is no top entry. Pick a winner manually." });
            entryId = top;
        }

        if (!await _context.CosplayEntries.AnyAsync(e => e.Id == entryId.Value))
            return NotFound(new { message = "That entry doesn't exist." });

        var headline = (req.Headline ?? "").Trim();
        if (headline.Length > 120) return BadRequest(new { message = "Headline must be 120 characters or less." });
        if (headline.Length == 0) headline = "2026 Anime Fest Winner";

        var cfg = await _context.CosplayConfigs.FirstOrDefaultAsync(c => c.Id == 1);
        if (cfg == null) { cfg = new CosplayConfig(); _context.CosplayConfigs.Add(cfg); }

        cfg.WinnerEntryId = entryId;
        cfg.WinnerHeadline = headline;
        if (req.Publish && !cfg.WinnerPublished) cfg.WinnerPublishedAt = DateTime.UtcNow;
        cfg.WinnerPublished = req.Publish;
        cfg.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        return Ok(new { message = req.Publish ? "Winner published!" : "Winner saved (not public).", entryId });
    }

    [Authorize]
    [HttpDelete("admin/winner")]
    public async Task<IActionResult> UnpublishWinner()
    {
        if (!await IsStrictAdminAsync()) return Forbid();

        var cfg = await _context.CosplayConfigs.FirstOrDefaultAsync(c => c.Id == 1);
        if (cfg == null) return Ok(new { message = "Nothing to unpublish." });

        cfg.WinnerPublished = false;
        cfg.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return Ok(new { message = "Winner hidden from the public." });
    }
}
