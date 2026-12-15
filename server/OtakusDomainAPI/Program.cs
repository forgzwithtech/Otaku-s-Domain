using System.Security.Claims;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using OtakusDomainAPI.Data;
using OtakusDomainAPI.Models;
using OtakusDomainAPI.Services;

// 1. Force polling over Linux inotify to avoid container handle exhaustion on Render
Environment.SetEnvironmentVariable("DOTNET_USE_POLLING_FILE_WATCHER", "true");
AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);

// 2. Build WebApplication without reloadOnChange file watchers
var builderOptions = new WebApplicationOptions
{
    Args = args,
    ContentRootPath = AppContext.BaseDirectory
};

var builder = WebApplication.CreateBuilder(builderOptions);

builder.Configuration.Sources.Clear();
builder.Configuration
    .AddJsonFile("appsettings.json", optional: true, reloadOnChange: false)
    .AddJsonFile($"appsettings.{builder.Environment.EnvironmentName}.json", optional: true, reloadOnChange: false)
    .AddEnvironmentVariables();

// Configure Render Port Binding (0.0.0.0:$PORT)
var port = Environment.GetEnvironmentVariable("PORT") ?? "8080";
builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

// 3. Database Configuration with Connection Resiliency
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString, npgsqlOptions =>
    {
        npgsqlOptions.EnableRetryOnFailure(
            maxRetryCount: 3,
            maxRetryDelay: TimeSpan.FromSeconds(5),
            errorCodesToAdd: null);
    }));

// 4. CORS Policy Setup
// Extra origins can be added on Render with the env var  Cors__AllowedOrigins = https://a.com,https://b.com
var allowedOrigins = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
{
    "http://localhost:5173",
    "http://localhost:4173",
    "https://theotakusdomain.vercel.app"
};
foreach (var o in (builder.Configuration["Cors:AllowedOrigins"] ?? "")
             .Split(new[] { ',', ';' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
    allowedOrigins.Add(o.TrimEnd('/'));

builder.Services.AddCors(options =>
{
    options.AddPolicy("OtakusDomainPolicy", policy =>
    {
        policy.SetIsOriginAllowed(origin =>
              {
                  if (allowedOrigins.Contains(origin.TrimEnd('/'))) return true;
                  // Vercel preview deployments of this project (theotakusdomain-git-xyz.vercel.app)
                  return Uri.TryCreate(origin, UriKind.Absolute, out var u)
                      && u.Scheme == Uri.UriSchemeHttps
                      && u.Host.StartsWith("theotakusdomain", StringComparison.OrdinalIgnoreCase)
                      && u.Host.EndsWith(".vercel.app", StringComparison.OrdinalIgnoreCase);
              })
              .AllowAnyHeader()
              .AllowAnyMethod()
              .SetPreflightMaxAge(TimeSpan.FromHours(1));
    });
});

// 5. Global JSON Serialization Settings
builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.ReferenceHandler = ReferenceHandler.IgnoreCycles;
        options.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
    });

// 6. Supabase JWT Auth Setup
var jwksUri = builder.Configuration["Supabase:JwksUri"];
var jwtIssuer = builder.Configuration["Supabase:Issuer"];
var jwks = new JwksCache(jwksUri);

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            // Keys are cached (the old code downloaded the JWKS on EVERY request with a blocking .Result,
            // which starves the thread pool on Render and shows up as random timeouts / CORS errors).
            IssuerSigningKeyResolver = (token, securityToken, kid, parameters) => jwks.GetKeys(kid),
            ValidateIssuer = !string.IsNullOrWhiteSpace(jwtIssuer),
            ValidIssuer = jwtIssuer,
            ValidateAudience = false,
            ValidateLifetime = true,
            NameClaimType = ClaimTypes.NameIdentifier,
            RoleClaimType = ClaimTypes.Role
        };
    });

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("AdminOnly", policy => policy.RequireRole("Admin"));
    options.AddPolicy("AdultOnly", policy => policy.RequireClaim("is_18_plus", "true"));
});

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

// 7. Dependency Injection Services
builder.Services.AddHttpClient<IPaystackService, PaystackService>();
builder.Services.AddScoped<IEmailService, EmailService>();

var app = builder.Build();

// CORS executes first to ensure headers exist on all status codes
app.UseCors("OtakusDomainPolicy");

// Turn unhandled exceptions into a JSON 500 *after* CORS has added its headers.
// Without this, a crash returns a bare 500 with no Access-Control-Allow-Origin header and the browser
// reports it as a CORS error instead of the real problem.
app.Use(async (ctx, next) =>
{
    try { await next(); }
    catch (Exception ex)
    {
        var logger = ctx.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("Unhandled");
        logger.LogError(ex, "Unhandled exception on {Method} {Path}", ctx.Request.Method, ctx.Request.Path);
        if (ctx.Response.HasStarted) throw;
        ctx.Response.StatusCode = StatusCodes.Status500InternalServerError;
        await ctx.Response.WriteAsJsonAsync(new { message = "Server error. Please try again in a moment.", error = ex.GetType().Name });
    }
});

app.UseSwagger();
app.UseSwaggerUI(c =>
{
    c.SwaggerEndpoint("/swagger/v1/swagger.json", "Otaku's Domain API v1");
    c.RoutePrefix = "swagger";
});

// Instant Health Endpoints for Render routing
app.MapGet("/", () => Results.Ok(new 
{ 
    status = "Online", 
    service = "Otaku's Domain Core Engine", 
    timestamp = DateTime.UtcNow 
}));

app.MapGet("/health", () => Results.Ok("healthy"));

app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

// 8. Non-blocking Database Seeding
_ = Task.Run(async () =>
{
    await Task.Delay(500);
    using var scope = app.Services.CreateScope();

    // Make sure the cosplay tables exist (idempotent). The EF migrations in this repo do not contain them.
    try
    {
        var schemaDb = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await CosplaySchema.EnsureAsync(schemaDb);
        Console.WriteLine("[Startup] Cosplay tables verified.");
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[Startup] Cosplay schema check failed: {ex.Message}");
    }

    try
    {
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var utcNow = DateTime.UtcNow;
        var startOfDay = DateTime.SpecifyKind(utcNow.Date, DateTimeKind.Utc);
        var endOfDay = startOfDay.AddDays(1);

        if (!await db.DailyTrials.AnyAsync(t => t.ActiveDate >= startOfDay && t.ActiveDate < endOfDay))
        {
            db.DailyTrials.Add(new DailyTrial
            {
                Question = "Who forged Ichigo Kurosaki's true dual Zangetsu blades?",
                CorrectAnswer = "Oetsu Nimaiya",
                RewardPoints = 50,
                ActiveDate = startOfDay
            });
            await db.SaveChangesAsync();
        }

        if (!await db.LandingSlides.AnyAsync())
        {
            db.LandingSlides.AddRange(
                new LandingSlide 
                { 
                    Panel = "01", 
                    Tag = "Next IRL Drop", 
                    Stamp = "EP. 01 — LIVE EVENT", 
                    Sfx = "GATHER!!", 
                    Title1 = "Anime", 
                    Title2 = "Fest", 
                    Kanji = "オタクコネクト", 
                    Desc = "500+ fans. Watch party, cosplay showdown, guild war points on the line.", 
                    BtnText = "Grab Your Tickets", 
                    TargetUrl = "/events",
                    ImageUrl = "/assets/fest.jpeg", 
                    DisplayOrder = 1 
                },
                new LandingSlide 
                { 
                    Panel = "02", 
                    Tag = "Seasonal Radar", 
                    Stamp = "TRANSMISSION // LIVE", 
                    Sfx = "DROP!", 
                    Title1 = "Today's", 
                    Title2 = "Drops", 
                    Kanji = "最新のリリース", 
                    Desc = "Demon Slayer Hashira Training Arc Ep 4 is out. Jump in the forums.", 
                    BtnText = "Enter The Vault", 
                    TargetUrl = "/vault",
                    ImageUrl = "/assets/fest.jpeg", 
                    DisplayOrder = 2 
                }
            );
            await db.SaveChangesAsync();
        }

        if (!await db.StoreProducts.AnyAsync())
        {
            var apparelCat = await db.StoreCategories.FirstOrDefaultAsync(c => c.Slug == "shirts") 
                ?? new StoreCategory { Name = "T-Shirts & Tops", Slug = "shirts", KanjiTitle = "上着", DisplayOrder = 1 };
            
            var headwearCat = await db.StoreCategories.FirstOrDefaultAsync(c => c.Slug == "caps") 
                ?? new StoreCategory { Name = "Caps & Headwear", Slug = "caps", KanjiTitle = "頭飾", DisplayOrder = 2 };
            
            if (apparelCat.Id == 0) db.StoreCategories.Add(apparelCat);
            if (headwearCat.Id == 0) db.StoreCategories.Add(headwearCat);
            await db.SaveChangesAsync();

            var aotDrop = await db.StoreCollectionDrops.FirstOrDefaultAsync(d => d.Slug == "survey-corps-01") 
                ?? new StoreCollectionDrop
                {
                    Title = "The Survey Corps Division // Drop 01",
                    Slug = "survey-corps-01",
                    ThemeTag = "SHINGEKI_CORE",
                    KanjiSubtitle = "調査兵団限定コレクション",
                    BannerImageUrl = "/assets/fest.jpeg",
                    IsActive = true
                };

            if (aotDrop.Id == 0) 
            { 
                db.StoreCollectionDrops.Add(aotDrop); 
                await db.SaveChangesAsync(); 
            }

            var aotTee = new StoreProduct
            {
                CategoryId = apparelCat.Id,
                CollectionDropId = aotDrop.Id,
                Title = "Wings of Freedom Heavyweight Oversized Tee",
                Slug = "aot-wings-of-freedom-tee",
                Tagline = "240 GSM Luxury Streetwear • Distressed Scout Regiment Edition",
                Description = "Heavyweight 240 GSM combed cotton tee engineered with customizable front, back, and detail view angles.",
                BasePrice = 12500.00m,
                ThumbnailUrl = "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=1000&auto=format&fit=crop",
                AvailableSizesJson = "[\"S\",\"M\",\"L\",\"XL\",\"XXL\"]",
                IsFeatured = true,
                IsSoldOut = false
            };
            db.StoreProducts.Add(aotTee);
            await db.SaveChangesAsync();

            db.StoreProductVariants.AddRange(
                new StoreProductVariant
                {
                    ProductId = aotTee.Id,
                    ColorName = "Obsidian Black",
                    ColorHex = "#121212",
                    AngleImagesJson = "[{\"viewAngleName\":\"Front Chest\",\"imageUrl\":\"https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=1000&auto=format&fit=crop\"}]",
                    AdditionalPrice = 0.00m
                }
            );

            var otakuCap = new StoreProduct
            {
                CategoryId = headwearCat.Id,
                CollectionDropId = aotDrop.Id,
                Title = "Otaku's Domain Kanji Structured Snapback Cap",
                Slug = "otakus-domain-kanji-snapback",
                Tagline = "3D Embroidered Front Panel • Akure Sector Edition",
                Description = "High-profile structured snapback cap with reinforced wool-blend construction.",
                BasePrice = 7500.00m,
                ThumbnailUrl = "https://images.unsplash.com/photo-1588850561407-ed78c282e89b?q=80&w=1000&auto=format&fit=crop",
                AvailableSizesJson = "[\"ONE SIZE\"]",
                IsFeatured = true,
                IsSoldOut = false
            };
            db.StoreProducts.Add(otakuCap);
            await db.SaveChangesAsync();

            db.StoreProductVariants.Add(new StoreProductVariant
            {
                ProductId = otakuCap.Id,
                ColorName = "Pitch Black",
                ColorHex = "#09090b",
                AngleImagesJson = "[{\"viewAngleName\":\"Front 3D Kanji\",\"imageUrl\":\"https://images.unsplash.com/photo-1588850561407-ed78c282e89b?q=80&w=1000&auto=format&fit=crop\"}]",
                AdditionalPrice = 0.00m
            });
            await db.SaveChangesAsync();
        }
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[Background DB Warning]: {ex.Message}");
    }
});

app.Run();

// ---------------------------------------------------------------------------
// Helpers (type declarations must stay below the top-level statements)
// ---------------------------------------------------------------------------
sealed class JwksCache
{
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(8) };
    private readonly string? _uri;
    private readonly object _lock = new();
    private IList<SecurityKey> _keys = new List<SecurityKey>();
    private DateTime _fetchedAtUtc = DateTime.MinValue;

    public JwksCache(string? uri) { _uri = uri; }

    public IEnumerable<SecurityKey> GetKeys(string? kid)
    {
        if (string.IsNullOrWhiteSpace(_uri)) return Array.Empty<SecurityKey>();

        var age = DateTime.UtcNow - _fetchedAtUtc;
        var hasKeys = _keys.Count > 0;
        var kidKnown = kid == null || _keys.Any(k => k.KeyId == kid);

        // fresh enough and the token's key is known -> no network call
        if (hasKeys && kidKnown && age < TimeSpan.FromHours(1)) return _keys;
        // unknown kid (key rotation) or stale -> refresh, but never more than once per 30s
        if (age < TimeSpan.FromSeconds(30)) return _keys;

        lock (_lock)
        {
            age = DateTime.UtcNow - _fetchedAtUtc;
            if (age < TimeSpan.FromSeconds(30)) return _keys;
            try
            {
                var json = Http.GetStringAsync(_uri).GetAwaiter().GetResult();
                var fresh = new JsonWebKeySet(json).GetSigningKeys();
                if (fresh.Count > 0) _keys = fresh;
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[JWKS] refresh failed: {ex.Message}"); // keep serving the old keys
            }
            _fetchedAtUtc = DateTime.UtcNow;
            return _keys;
        }
    }
}

static class CosplaySchema
{
    public static async Task EnsureAsync(AppDbContext db)
    {
        const string sql = """
CREATE TABLE IF NOT EXISTS public."CosplayEntries" (
  "Id" integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  "UserId" uuid NOT NULL REFERENCES public."UserProfiles"("Id") ON DELETE CASCADE,
  "FullName" varchar(100) NOT NULL,
  "StageName" varchar(60),
  "Gender" varchar(30) NOT NULL,
  "CharacterName" varchar(100) NOT NULL,
  "SeriesName" varchar(100) NOT NULL,
  "BuildType" varchar(20) NOT NULL DEFAULT 'Handmade',
  "Bio" varchar(600),
  "WhatsApp" varchar(30) NOT NULL,
  "Instagram" varchar(60),
  "ReferenceImageUrl" text,
  "PerformancePhotoUrl" text NOT NULL,
  "GalleryImagesJson" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "AcceptedRules" boolean NOT NULL DEFAULT false,
  "IsHidden" boolean NOT NULL DEFAULT false,
  "CreatedAt" timestamp without time zone NOT NULL DEFAULT (now() at time zone 'utc'),
  "UpdatedAt" timestamp without time zone NOT NULL DEFAULT (now() at time zone 'utc')
);
CREATE UNIQUE INDEX IF NOT EXISTS "IX_CosplayEntries_UserId" ON public."CosplayEntries" ("UserId");

CREATE TABLE IF NOT EXISTS public."CosplayVotes" (
  "Id" integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  "EntryId" integer NOT NULL REFERENCES public."CosplayEntries"("Id") ON DELETE CASCADE,
  "VoterId" uuid NOT NULL,
  "CreatedAt" timestamp without time zone NOT NULL DEFAULT (now() at time zone 'utc')
);
CREATE UNIQUE INDEX IF NOT EXISTS "IX_CosplayVotes_VoterId" ON public."CosplayVotes" ("VoterId");
CREATE INDEX IF NOT EXISTS "IX_CosplayVotes_EntryId" ON public."CosplayVotes" ("EntryId");

CREATE TABLE IF NOT EXISTS public."CosplayConfigs" (
  "Id" integer PRIMARY KEY,
  "RegistrationClosesUtc" timestamp without time zone,
  "VotingOpensUtc" timestamp without time zone,
  "VotingClosesUtc" timestamp without time zone,
  "WinnerEntryId" integer,
  "WinnerHeadline" varchar(120) NOT NULL DEFAULT '2026 Anime Fest Winner',
  "WinnerPublished" boolean NOT NULL DEFAULT false,
  "WinnerPublishedAt" timestamp without time zone,
  "UpdatedAt" timestamp without time zone NOT NULL DEFAULT (now() at time zone 'utc')
);
INSERT INTO public."CosplayConfigs" ("Id") VALUES (1) ON CONFLICT ("Id") DO NOTHING;
""";
        await db.Database.ExecuteSqlRawAsync(sql);

        // Keep WhatsApp numbers / emails off the public Supabase REST API (the .NET API role bypasses RLS).
        try
        {
            await db.Database.ExecuteSqlRawAsync("""
ALTER TABLE public."CosplayEntries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."CosplayVotes"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."CosplayConfigs" ENABLE ROW LEVEL SECURITY;
""");
        }
        catch (Exception ex) { Console.WriteLine($"[Startup] RLS step skipped: {ex.Message}"); }
    }
}
