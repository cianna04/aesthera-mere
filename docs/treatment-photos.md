# Treatment photo selection

Thirteen cards were updated through the deployed superadmin editor: twelve previously empty cards and one broken image (Korean Age Defy Facial). Unmatched cards were left unchanged. This selection uses retouched USB photographs; generated medical still lifes and synthetic model photographs were excluded from publication.

The nine final assets are in [`public/images/treatments/prepared`](../public/images/treatments/prepared). Each is 1200 × 900 WebP, matching the existing 4:3 treatment-card frames. Their warm beige/taupe grading was reviewed together and against the existing site imagery. Retouching used built-in `image_gen` with identity-preservation and subtle skin-smoothing instructions; the original USB files were not changed. The final prompt set and source filenames are recorded in [treatment-photo-prompts.json](treatment-photo-prompts.json).

| Treatment | Prepared image |
| --- | --- |
| Korean Age Defy Facial | skin-male.webp |
| Thera Premium Filler | volume-male.webp |
| Thera Elite Filler | skin-male.webp |
| Thera HIFU Contouring (12D) – Face & Neck | face-lift.webp |
| Ultraformer MPT – Face & Neck | contour-male.webp |
| Thera HIFU Contouring (12D) – Body | body-female.webp |
| Thera Exilift 360 | body-arms.webp |
| TheraSculpt Neo | body-tone.webp |
| TheraPRP Regenerative Therapy – Hair | hair-care.webp |
| Hair TheraXosomes Premium – Dr. Pen | long-hair.webp |
| Hair TheraXosomes Premium – RemeePro | volume-male.webp |
| Hair TheraXosomes Elite (ASCE+) – Dr. Pen | contour-male.webp |
| Hair TheraXosomes Elite (ASCE+) – RemeePro | skin-male.webp |

No new assignment repeats a model within its main treatment category. Models already present on existing cards were also considered when selecting these assignments. The photographs illustrate the treatment target area; they are not before/after evidence or documented treatment outcomes. Cryolipo was left unchanged because the proposed crop did not sufficiently show the abdomen.

The public body and hair cards were inspected in the rendered site, including the 4:3 image boxes and successful image loading. The read-only verification command checks each live storage image against the SHA-256 hash of the prepared local file:

```powershell
node --env-file=.env.local scripts/verify-treatment-photos.mjs
```

The application uses the managed treatment records. The superadmin saves update those records and refresh the public treatment cache; no application-code deployment is required for these content changes.
