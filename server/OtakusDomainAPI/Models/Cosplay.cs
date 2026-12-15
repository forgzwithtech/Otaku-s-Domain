using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace OtakusDomainAPI.Models;

public class CosplayEntry
{
    [Key]
    public int Id { get; set; } // doubles as the public entry number (#001, #002...)

    public Guid UserId { get; set; }

    [ForeignKey(nameof(UserId))]
    public UserProfile? User { get; set; }

    [Required, MaxLength(100)]
    public string FullName { get; set; } = string.Empty;

    [MaxLength(60)]
    public string? StageName { get; set; }

    [Required, MaxLength(30)]
    public string Gender { get; set; } = string.Empty;

    [Required, MaxLength(100)]
    public string CharacterName { get; set; } = string.Empty;

    [Required, MaxLength(100)]
    public string SeriesName { get; set; } = string.Empty;

    // Handmade | Mixed | Bought
    [Required, MaxLength(20)]
    public string BuildType { get; set; } = "Handmade";

    [MaxLength(600)]
    public string? Bio { get; set; }

    // PRIVATE - organisers only, never returned by public endpoints
    [Required, MaxLength(30)]
    public string WhatsApp { get; set; } = string.Empty;

    [MaxLength(60)]
    public string? Instagram { get; set; }

    // Picture of the original character
    public string? ReferenceImageUrl { get; set; }

    // The cosplayer wearing the cosplay (main card image)
    [Required]
    public string PerformancePhotoUrl { get; set; } = string.Empty;

    // Extra shots / work-in-progress, JSON array of urls (max 4)
    [Column(TypeName = "jsonb")]
    public string GalleryImagesJson { get; set; } = "[]";

    public bool AcceptedRules { get; set; }

    // Admin can hide an entry (rule break, inappropriate image, etc.)
    public bool IsHidden { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public List<CosplayVote> Votes { get; set; } = new();
}

public class CosplayVote
{
    [Key]
    public int Id { get; set; }

    public int EntryId { get; set; }

    [ForeignKey(nameof(EntryId))]
    public CosplayEntry? Entry { get; set; }

    // One vote per account (enforced by a unique index)
    public Guid VoterId { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

// Single-row table (Id = 1). Admin-editable schedule + winner announcement.
// A null time means "use the default schedule".
public class CosplayConfig
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.None)]
    public int Id { get; set; } = 1;

    public DateTime? RegistrationClosesUtc { get; set; }
    public DateTime? VotingOpensUtc { get; set; }
    public DateTime? VotingClosesUtc { get; set; }

    public int? WinnerEntryId { get; set; }

    [MaxLength(120)]
    public string WinnerHeadline { get; set; } = "2026 Anime Fest Winner";

    public bool WinnerPublished { get; set; }
    public DateTime? WinnerPublishedAt { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
