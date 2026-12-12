import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';

import '../engine/session.dart';
import '../glyphs/glyph_set.dart';
import 'geometry.dart';

/// A numeral leaving the screen: the old hero during a tick or a reset.
final class Ghost {
  Ghost({
    required this.text,
    required this.fit,
    required this.body,
    required this.direction,
    this.offset = 0,
    this.changed,
  });

  final String text;
  final Fit fit;
  final double body;

  /// Vertical offset the hero had when it left, so it departs from where it was.
  final double offset;

  /// -1 drifts up, +1 drifts down.
  final double direction;

  /// Glyph indices that changed. Null means the whole run leaves.
  final List<bool>? changed;
  double progress = 0;

  double get roll => Curves.easeInOutCubicEmphasized.transform(progress.clamp(0.0, 1.0));
}

/// Everything the painter needs for one frame. Mutated by the stage, then repainted.
final class Scene extends ChangeNotifier {
  Geometry? geometry;
  double time = 0;
  double drift = 0;

  double day = 0;
  double tide = 0;
  double wave = 1;
  double flood = 0;
  double ripple = 0;
  double dusk = 0;
  double ember = 0;
  double minute = 0;
  String mode = '';
  double dim = 0;

  /// Reduce Motion: the flood fades in place instead of rising and draining.
  bool still = false;

  bool selecting = true;
  double dial = 25;

  /// 1 when the feed is at rest, 0 while it moves. The label only shows at rest,
  /// because moving numerals sweep through its line.
  double feedRest = 1;
  double spread = 0;

  String hero = '25';
  double body = Body.selecting;
  double press = 0;
  double nudge = 0;
  double enter = 1;
  Ghost? ghost;

  String label = '';
  String caption = '';
  double captionAlpha = 0;

  void repaint() => notifyListeners();
}

final class ScenePainter extends CustomPainter {
  ScenePainter(this.scene, this.program) : super(repaint: scene);

  final Scene scene;
  final ui.FragmentProgram program;
  final _pool = <ui.FragmentShader>[];
  var _used = 0;
  double _sunriseY = 0;
  final _labels = <(String, double, double), TextPainter>{};
  final _placed = <(Path, double, double, double, double), Path>{};

  @override
  void paint(Canvas canvas, Size size) {
    final g = scene.geometry;
    if (g == null) return;
    _used = 0;
    final s = scene;

    final feedAlpha = s.selecting ? 1.0 : 1 - s.spread;
    final items = feedAlpha > 0.01
        ? feedItems(s.dial, g, spread: s.selecting ? 0 : s.spread, caption: s.captionAlpha)
        : const <FeedItem>[];
    _sunriseY = s.selecting && items.isNotEmpty && items.first.value == stopwatchValue
        ? items.first.center.dy
        : g.heroCenter.dy;
    canvas.drawRect(Offset.zero & size, Paint()..shader = _shader(size, g, 0, 1));

    if (s.day < 1) _sky(canvas, size);
    for (final item in items) {
      final isCenter = item.distance.abs() < 0.5;
      if (!s.selecting && isCenter) continue;
      final alpha = item.alpha * (isCenter ? s.enter : feedAlpha);
      if (alpha < 0.01) continue;
      final t = (1 - item.distance.abs()).clamp(0.0, 1.0);
      _glyphs(
        canvas,
        item.text,
        center: item.center,
        scale: item.scale,
        wdth: item.wdth,
        body: Body.neighbor + (Body.selecting - Body.neighbor) * t,
        paint: Paint()..shader = _shader(size, g, item.value == stopwatchValue ? 3 : 1, alpha),
      );
    }

    if (!s.selecting) _hero(canvas, size, g);
    if (s.ghost case final ghost?) _depart(canvas, size, g, ghost);
    _texts(canvas, size, g);
    if (!s.selecting && s.spread > 0.01) _dial(canvas, size, g);
  }

  // Pinpricks drift down with a timer and up with a stopwatch. Each has
  // its own period so they do not blink on the beat.
  void _sky(Canvas canvas, Size size) {
    final s = scene;
    final paint = Paint();
    final shortest = size.shortestSide;
    for (var i = 1; i <= 94; i++) {
      final depth = (i * 0.75487766) % 1;
      final phase = i * 17.3 + s.time * (0.7 + depth);
      final x = ((i * 0.61803399) % 1) * size.width + 4 * math.sin(phase * 0.5);
      final y = (size.height * ((i * 0.432137) % 1) + s.drift * (2 + 7 * depth)) % size.height;
      final alpha = (0.35 + 0.28 * math.sin(phase)) * (1 - s.dim * 0.6) * (1 - s.day);
      paint.color = const Color(0xfff8fcff).withValues(alpha: alpha);
      final pos = Offset(x, y);
      final r = (0.3 + depth * 0.95) * shortest / 390;
      canvas.drawCircle(pos, r, paint);
      if (i % 11 == 0 && (y < size.height * 0.24 || y > size.height * 0.68)) {
        _star(canvas, pos, (alpha + 0.4) * shortest * 0.013, paint);
      }
    }
  }

  void _star(Canvas canvas, Offset center, double radius, Paint paint) {
    final path = Path()..moveTo(center.dx, center.dy - radius);
    for (final direction in const [Offset(0.73, 0), Offset(0, 1), Offset(-0.73, 0), Offset(0, -1)]) {
      final end = center + direction * radius;
      path.quadraticBezierTo(center.dx, center.dy, end.dx, end.dy);
    }
    canvas.drawPath(path, paint);
  }

  void _dial(Canvas canvas, Size size, Geometry g) {
    final s = scene;
    final opacity = ((s.spread - 0.48) / 0.52).clamp(0.0, 1.0);
    if (opacity == 0) return;
    final em = g.labelSize;
    final top = g.heroCenter.dy - g.referenceHeight / 2;
    final y = (top + g.safe.top) / 2;
    final cx = g.heroCenter.dx;
    final font = em * 0.82;
    final title = _labelPainter(s.mode, font, 620);
    final width = title.width + font * 1.55;
    final symbol = Offset(cx - width / 2 + font * 0.55, y);
    final radius = font * 0.55;
    final brush = Paint()
      ..shader = _shader(size, g, 2, opacity)
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = font * 0.115;
    final dir = s.day + s.ember > 0.5 ? -1.0 : 1.0;
    canvas.drawCircle(symbol, radius, brush);
    final dy = radius * dir * 0.55;
    if (s.dim > 0.5) {
      for (final dx in [-0.17, 0.17]) {
        final x = symbol.dx + font * dx;
        canvas.drawLine(Offset(x, y - font * 0.21), Offset(x, y + font * 0.21), brush);
      }
    } else {
      final tip = symbol.translate(0, dy);
      canvas.drawLine(symbol.translate(0, -dy), tip, brush);
      for (final dx in [-0.27, 0.27]) {
        canvas.drawLine(tip, symbol.translate(font * dx, 0), brush);
      }
    }
    _paintLabel(canvas, size, g, title, Offset(cx + width / 2 - title.width, y - title.height / 2), opacity);

    // The head glides between five-second marks along a parabolic arc.
    final base = g.labelTop(s.hero) + em * 1.45 + g.captionSize * 2.2 * s.captionAlpha;
    final room = g.safe.bottom - base;
    if (room < em * 1.5) return;
    final span = math.min(g.safe.width * 0.82, em * 18);
    final arc = math.min(room * 0.26, span * 0.15);
    final center = base + room * 0.51;
    Offset point(double t) => Offset(cx + (t - 0.5) * span, center - arc * math.pow(2 * t - 1, 2));
    final light = s.day < 0.5;
    final ink = light ? const Color(0xffefffff) : const Color(0xff440622);
    final pen = Paint();
    final head = point(s.minute);
    final tension = ((s.dusk - 0.55) / 0.45).clamp(0.0, 1.0);
    final aura = Rect.fromCircle(center: head, radius: em * ((light ? 1.7 : 2.32) + 0.5 * s.ripple + 2 * tension));
    final glow = light ? const Color(0xff9befff) : const Color(0xfffff49f);
    canvas.drawOval(
      aura,
      Paint()
        ..shader = ui.Gradient.radial(head, aura.width / 2, [
          glow.withValues(alpha: (light ? 0.55 : 0.86) * opacity),
          glow.withValues(alpha: 0),
        ]),
    );
    // The control point is the tangent intersection for the partial arc.
    void stroke(double end, double width, double alpha) {
      final stop = point(end);
      final trail = Path()
        ..moveTo(point(0).dx, point(0).dy)
        ..quadraticBezierTo(cx - span * (1 - end) / 2, center - arc + 2 * arc * end, stop.dx, stop.dy);
      pen
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeWidth = em * width
        ..color = ink.withValues(alpha: opacity * alpha);
      canvas.drawPath(trail, pen);
    }

    stroke(1, 0.14, light ? 0.46 - 0.32 * tension : 0.29);
    stroke(s.minute, 0.27 + 0.22 * tension, 0.98);
    pen.style = PaintingStyle.fill;
    final sign = s.day + s.ember < 0.5 ? 1 : -1;
    for (var i = 0; i <= 12; i++) {
      final tick = i / 12;
      if ((tick - s.minute).abs() * span < em * 0.64) continue;
      pen.color = ink.withValues(
        alpha: opacity * (tick <= s.minute ? 1 : (light ? 0.80 : 0.56) - (light ? 0.71 : 0.4) * tension),
      );
      canvas.drawCircle(point(tick), em * (i % 3 == 0 ? 0.3 : 0.226), pen);
    }
    // A short luminous wake follows the minute hand in either direction.
    for (var i = 1; i <= 36; i++) {
      final t = s.minute + sign * i / 320;
      if (t < 0 || t > 1) break;
      pen.color = ink.withValues(alpha: opacity * 0.36 * (1 - i / 36));
      canvas.drawCircle(point(t), em * 0.235 * (1 - i / 36), pen);
    }
    pen.color = ink.withValues(alpha: opacity);
    canvas.drawCircle(head, em * (0.54 + 0.075 * s.ripple + 0.29 * tension), pen);
    pen.color = (light ? const Color(0xff22164c) : const Color(0xffffdb66)).withValues(alpha: opacity);
    canvas.drawCircle(head.translate(em * sign * 0.085, 0), em * 0.34, pen);
  }

  // Make the picker watch out of the same zero that starts the count.
  void _stopwatch(Canvas canvas, Offset center, double scale, Paint paint) {
    final r = scale * 0.43;
    final c = center.translate(0, r * 0.07);
    _glyphs(canvas, '0', center: c, scale: scale * 1.01, wdth: 115, body: 0.46, paint: paint);
    final hand = Offset.fromDirection(scene.time * 0.72 - 1.2, r * 0.26);
    paint
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = r * 0.109;
    canvas.drawLine(c, c + hand, paint);
    canvas.drawLine(c.translate(0, -r * 0.95), c.translate(0, -r * 1.1), paint);
    canvas.drawLine(c.translate(-r * 0.105, -r * 1.10), c.translate(r * 0.105, -r * 1.10), paint);
    paint.style = PaintingStyle.fill;
    canvas.drawCircle(c, r * 0.095, paint);
  }

  void _hero(Canvas canvas, Size size, Geometry g) {
    final s = scene;
    final fit = g.fit(s.hero);
    final squashX = 1 + 0.035 * s.press + 0.008 * s.ripple;
    final squashY = 1 - 0.07 * s.press - 0.014 * s.ripple;
    final center = g.heroCenter.translate(0, s.nudge);
    final travel = g.referenceHeight * 0.55;
    final ghost = s.ghost;
    final changed = ghost?.changed;
    final roll = ghost?.roll ?? 1;

    final steady = Paint()..shader = _shader(size, g, 1, 1);
    if (ghost == null || changed != null) {
      _glyphs(
        canvas,
        s.hero,
        center: center,
        scale: fit.scale,
        wdth: fit.wdth,
        body: s.body,
        sx: squashX,
        sy: squashY,
        paint: steady,
        include: changed == null ? null : (i) => !changed[i],
      );
    }
    // Stop before a compressed outline degenerates into a horizontal line.
    if (ghost != null && roll > 0.05) {
      _glyphs(
        canvas,
        s.hero,
        center: center.translate(0, -ghost.direction * (1 - roll) * travel),
        scale: fit.scale,
        wdth: fit.wdth,
        body: s.body,
        sx: squashX,
        sy: squashY * roll,
        paint: Paint()..shader = _shader(size, g, 1, math.sqrt(roll) * ((roll - 0.05) * 5).clamp(0.0, 1.0)),
        include: changed == null ? null : (i) => changed[i],
        slotScale: fit.scale,
      );
    }
  }

  void _depart(Canvas canvas, Size size, Geometry g, Ghost ghost) {
    final travel = g.referenceHeight * 0.55;
    final p = ghost.roll;
    if (p >= 0.95) return;
    final alpha = math.sqrt(1 - p) * ((0.95 - p) * 5).clamp(0.0, 1.0);
    final changed = ghost.changed;
    final center = g.heroCenter.translate(0, ghost.offset);
    _glyphs(
      canvas,
      ghost.text,
      center: center.translate(0, ghost.direction * p * travel),
      scale: ghost.fit.scale,
      sy: 1 - p,
      wdth: ghost.fit.wdth,
      body: ghost.body,
      paint: Paint()..shader = _shader(size, g, ghost.text == '+' ? 3 : 1, alpha),
      include: changed == null ? null : (i) => i < changed.length && changed[i],
      slotScale: ghost.fit.scale,
    );
  }

  void _texts(Canvas canvas, Size size, Geometry g) {
    final s = scene;
    final top = s.selecting ? _feedLabelTop(g) : g.labelTop(s.hero);
    // Between values the feed's numerals sweep through the label's line, so the
    // label steps aside while the feed moves and returns as it settles.
    final settled = s.selecting ? s.feedRest : 1.0;
    if (s.label.isNotEmpty && settled > 0.01) {
      _label(canvas, size, g, s.label, g.labelSize * (s.selecting ? 1 : 1.18), 650, top + s.nudge * 0.6, settled);
    }
    if (s.captionAlpha * settled > 0.01 && s.caption.isNotEmpty) {
      _label(
        canvas,
        size,
        g,
        s.caption,
        g.captionSize,
        520,
        top + g.labelSize * 1.7 + s.nudge * 0.6,
        s.captionAlpha * settled,
      );
    }
  }

  /// Glides between neighbors' label positions so the line never jumps mid-scroll.
  double _feedLabelTop(Geometry g) {
    final p = scene.dial.clamp(stopwatchValue.toDouble(), maxMinutes.toDouble());
    final below = g.labelTop(feedText(p.floor()));
    final above = g.labelTop(feedText(p.ceil()));
    return below + (above - below) * (p - p.floor());
  }

  void _label(
    Canvas canvas,
    Size size,
    Geometry g,
    String text,
    double fontSize,
    double weight,
    double top,
    double alpha,
  ) {
    final painter = _labelPainter(text, fontSize, weight);
    final offset = Offset(g.heroCenter.dx - painter.width / 2, top);
    _paintLabel(canvas, size, g, painter, offset, alpha);
  }

  TextPainter _labelPainter(String text, double size, double weight) =>
      _labels[(text, size, weight)] ??= _layoutLabel(text, size, weight);

  void _paintLabel(Canvas canvas, Size size, Geometry g, TextPainter painter, Offset offset, double alpha) {
    final bounds = (offset & painter.size).inflate(2);
    canvas.saveLayer(bounds, Paint());
    painter.paint(canvas, offset);
    canvas.drawRect(
      bounds,
      Paint()
        ..blendMode = BlendMode.srcIn
        ..shader = _shader(size, g, 2, alpha),
    );
    canvas.restore();
  }

  TextPainter _layoutLabel(String text, double fontSize, double weight) {
    if (_labels.length > 8) {
      for (final painter in _labels.values) {
        painter.dispose();
      }
      _labels.clear();
    }
    return TextPainter(
      text: TextSpan(
        text: text,
        style: TextStyle(
          fontFamily: 'Label',
          fontSize: fontSize,
          color: const Color(0xFFFFFFFF),
          letterSpacing: fontSize * 0.04,
          fontVariations: [FontVariation('wght', weight)],
          fontFeatures: const [FontFeature.tabularFigures()],
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
  }

  /// Draws a numeral run centered on [center]. Glyph slots are laid out at
  /// [slotScale] (defaults to [scale]) so a subset drawn at another scale stays
  /// in its slot.
  void _glyphs(
    Canvas canvas,
    String text, {
    required Offset center,
    required double scale,
    required double wdth,
    required double body,
    required Paint paint,
    double sx = 1,
    double sy = 1,
    double? slotScale,
    bool Function(int index)? include,
  }) {
    if (text == '+') {
      _stopwatch(canvas, center, scale * sy, paint);
      return;
    }
    final run = Glyphs.run(text, (wdth: wdth, wght: Weight.at(wdth, body.clamp(0.0, 1.03))));
    final kx = scale * sx;
    final ky = scale * sy;
    final slot = (slotScale ?? scale) * sx;
    final left = center.dx - run.advance * slot / 2;
    final baseline = center.dy - (run.top + run.bottom) / 2 * ky;
    for (var i = 0; i < run.glyphs.length; i++) {
      if (include != null && !include(i)) continue;
      final (path, x) = run.glyphs[i];
      final next = i + 1 < run.glyphs.length ? run.glyphs[i + 1].$2 : run.advance;
      final half = (next - x) / 2;
      if (text[i] == '+') {
        // Keep the sign the same size through +9 → +10. Only the digits carry liquid.
        final r = math.min(half * slot * 0.80, scene.geometry!.referenceHeight * 0.092) * sy;
        final c = Offset(left + (x + half) * slot, center.dy);
        final h = r * 0.23;
        final plus = Path()
          ..addRect(Rect.fromCenter(center: c, width: r * 2, height: h * 2))
          ..addRect(Rect.fromCenter(center: c, width: h * 2, height: r * 2));
        canvas.drawPath(plus, Paint()..color = const Color(0xffffefc9).withValues(alpha: sy.clamp(0.0, 1.0)));
      } else {
        canvas.drawPath(_place(path, kx, ky, left + (x + half) * slot - half * kx, baseline), paint);
      }
    }
  }

  /// Bakes the transform into the path (the shader reads local coordinates,
  /// so the canvas itself stays untransformed). Cached while the hero is still.
  Path _place(Path path, double kx, double ky, double tx, double ty) {
    final key = (path, kx, ky, tx, ty);
    final cached = _placed[key];
    if (cached != null) return cached;
    if (_placed.length > 48) _placed.clear();
    final matrix = Float64List(16)
      ..[0] = kx
      ..[5] = ky
      ..[10] = 1
      ..[12] = tx
      ..[13] = ty
      ..[15] = 1;
    return _placed[key] = path.transform(matrix);
  }

  ui.FragmentShader _shader(Size size, Geometry g, double mode, double alpha) {
    if (_used == _pool.length) _pool.add(program.fragmentShader());
    final shader = _pool[_used++];
    final s = scene;
    var i = 0;
    shader
      ..setFloat(i++, size.width)
      ..setFloat(i++, size.height)
      ..setFloat(i++, s.time)
      ..setFloat(i++, s.day)
      ..setFloat(i++, s.tide)
      ..setFloat(i++, s.wave)
      ..setFloat(i++, s.flood)
      ..setFloat(i++, s.ripple)
      ..setFloat(i++, s.dim)
      ..setFloat(i++, mode)
      ..setFloat(i++, alpha)
      ..setFloat(i++, g.heroCenter.dx)
      ..setFloat(i++, g.heroCenter.dy)
      ..setFloat(i++, s.still ? 1 : 0)
      ..setFloat(i++, s.dusk)
      ..setFloat(i++, s.ember)
      ..setFloat(i++, s.spread)
      ..setFloat(i++, s.selecting ? (s.dial / maxMinutes).clamp(0.0, 1.0) : s.minute)
      ..setFloat(i++, s.selecting ? g.referenceHeight : g.inkHeight(g.fit(s.hero)))
      ..setFloat(i++, (g.heroCenter.dy - g.referenceHeight / 2 + g.safe.top) / 2)
      ..setFloat(i++, g.labelSize)
      ..setFloat(i++, _sunriseY);
    return shader;
  }

  @override
  bool shouldRepaint(ScenePainter oldDelegate) => oldDelegate.scene != scene;
}
