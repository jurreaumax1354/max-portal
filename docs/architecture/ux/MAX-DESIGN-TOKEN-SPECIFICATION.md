<!-- coderabbit-ai-generated:v1 -->

# MAX design tokens 1.0.0

[JSON source](../../../apps/pages/src/styles/max-tokens.json) → [CSS reference](../../../apps/pages/src/styles/max-tokens.css) → [existing Portal aliases](../../../apps/pages/src/styles/portal-shell.css). The reference is scoped to `.portal-shell`. A consumer takes values at build time and owns its translation; never import another application's runtime. The [executable schema and comparison](../../../apps/pages/src/styles/max-tokens.test.mjs) checks the exact v1.0.0 key set and every exported value. Edit both files together and run `node --test apps/pages/src/styles/max-tokens.test.mjs` from the repository root.

| Group | Value and conversion |
| --- | --- |
| version | Semantic version string. Patch: compatible value correction; minor: additive role; major: removal, unit, shape or meaning change. Pin supported majors, ignore additive fields in readers and retain a local fallback on unsupported versions. Update the producer test for each release. |
| color | Opaque sRGB `#rrggbb`; text/muted on canvas, rail, surface and raised; on-primary on primary; error on alert-bg. Border is decorative. Info also identifies focus; success and warning are functional roles, not health probes. |
| font | Ordered family arrays; select an installed family or system fallback. No font download required. |
| rem | Positive multipliers of user body size. Title scales between title-min and title-max; Portal interpolates at 3vw. |
| px | Positive logical dimensions. Portal clamps nav, companion and gutter to min/max around 15vw, 25vw and 1.75vw. Navigation and rail thresholds are mirrored as media-query literals because CSS variables cannot supply those conditions. |

Export groups as `--max-<group>-<key>`; attach units to dimensions and comma-join quoted multiword font names. Preserve the host namespace and cascade. Portal retains its own elevation and specialist treatments.

## Optional Dart mapping (illustrative, no SELENE runtime change)

Given a validated decoded v1 JSON object and an existing Flutter dark theme, map only the roles the host adopts. Flutter supplies the Material classes. Keep local typography fallbacks, shapes and interaction controls.

```dart
ThemeData maxTheme(ThemeData host, Map<String, dynamic> tokens) {
  if (!(tokens['version'] as String).startsWith('1.')) return host;
  final colors = tokens['color'] as Map<String, dynamic>;
  Color role(String key) => Color(0xff000000 |
      int.parse((colors[key] as String).substring(1), radix: 16));
  return host.copyWith(
    scaffoldBackgroundColor: role('canvas'),
    focusColor: role('info'),
    colorScheme: host.colorScheme.copyWith(
      primary: role('primary'), onPrimary: role('on-primary'),
      surface: role('surface'), onSurface: role('text'),
      error: role('error'), onError: role('alert-bg'),
    ),
  );
}
```
