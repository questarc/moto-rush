import { Component, inject } from '@angular/core';
import { AudioService } from '../core/audio.service';
import { NavService } from '../core/nav.service';

@Component({
  selector: 'app-howto',
  template: `
    <div class="screen panel-screen">
      <header class="screen-head">
        <button class="btn btn-ghost" (click)="back()">← Back</button>
        <h2>How to Play</h2>
        <div></div>
      </header>
      <div class="howto">
        <section class="card">
          <h3>Controls</h3>
          <table class="controls">
            <thead><tr><th>Action</th><th>Keyboard</th><th>Touch</th><th>Gamepad</th></tr></thead>
            <tbody>
              <tr><td>Throttle</td><td><kbd>↑</kbd> <kbd>W</kbd> <kbd>Space</kbd></td><td>GAS (right)</td><td>RT / A</td></tr>
              <tr><td>Brake / Reverse</td><td><kbd>↓</kbd> <kbd>S</kbd></td><td>BRAKE (right)</td><td>LT / B</td></tr>
              <tr><td>Lean back</td><td><kbd>←</kbd> <kbd>A</kbd></td><td>↺ (left)</td><td>Left stick ←</td></tr>
              <tr><td>Lean forward</td><td><kbd>→</kbd> <kbd>D</kbd></td><td>↻ (left)</td><td>Left stick →</td></tr>
              <tr><td>Pause</td><td><kbd>Esc</kbd> <kbd>P</kbd></td><td>❚❚ button</td><td>Start</td></tr>
              <tr><td>Retry from checkpoint</td><td><kbd>Enter</kbd> / <kbd>R</kbd></td><td>Retry button</td><td>—</td></tr>
            </tbody>
          </table>
        </section>
        <section class="card">
          <h3>Riding tips</h3>
          <ul>
            <li><b>Match the ground.</b> Lean so both wheels land at the same time, parallel to the slope.</li>
            <li><b>Don't hit your head.</b> If the rider's helmet touches the ground, you crash.</li>
            <li><b>Carry speed into jumps.</b> Pits filled with water, acid or lava need a full-throttle run-up.</li>
            <li><b>Lean back on drops</b> and steep climbs; lean forward to stop wheelies from flipping you.</li>
            <li><b>Watch your fuel.</b> Grab red fuel cans to refill. Throttle burns fuel faster than coasting.</li>
            <li><b>Checkpoints</b> (flags) save your spot. The clock keeps running when you retry.</li>
          </ul>
        </section>
        <section class="card">
          <h3>Scoring &amp; rewards</h3>
          <ul>
            <li>🪙 <b>Coins</b> — 10 points each, and they're added to your wallet.</li>
            <li>🔄 <b>Flips</b> — backflips and frontflips score big; doubles and triples even more.</li>
            <li>🚀 <b>Big Air</b> and <b>Wheelies</b> earn bonus points.</li>
            <li>⭐ <b>Stars</b> — beat the par time for 3 stars, within 35% of par for 2 stars.</li>
            <li>🔧 Spend coins in the <b>Garage</b> on engine, tires, suspension and fuel upgrades.</li>
          </ul>
        </section>
      </div>
    </div>
  `,
})
export class HowToScreen {
  private readonly nav = inject(NavService);
  private readonly audio = inject(AudioService);

  protected back() {
    this.audio.play('click');
    this.nav.go('menu');
  }
}
