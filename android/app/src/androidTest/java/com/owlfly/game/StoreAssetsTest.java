package com.owlfly.game;

import android.app.Instrumentation;
import android.graphics.Bitmap;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.InputDevice;
import android.util.Log;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONArray;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class StoreAssetsTest {
    private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();

    private String evaluate(ActivityScenario<MainActivity> scenario, String js) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        scenario.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(js, value -> {
            result.set(value);
            done.countDown();
        }));
        // The shared emulator can be slow to schedule a freshly started renderer.
        // A missing callback is still a failure, not a skipped assertion.
        assertTrue("WebView JS callback", done.await(20, TimeUnit.SECONDS));
        return result.get();
    }

    private void waitFor(ActivityScenario<MainActivity> scenario, String predicate) throws Exception {
        long until = SystemClock.uptimeMillis() + 30000;
        do {
            if ("true".equals(evaluate(scenario, "Boolean(" + predicate + ")"))) return;
            SystemClock.sleep(100);
        } while (SystemClock.uptimeMillis() < until);
        try {
            Log.e("OwlFlyStoreAssets", "Timed-out DOM: " + evaluate(scenario,
                "JSON.stringify({url:location.href,focus:document.hasFocus(),visibility:document.visibilityState," +
                "h1:document.querySelector('h1')?.textContent,taps:window.__owlflyTapTrace," +
                "menu:document.querySelector('#menu')?.className,round:window.__owlflyStoreTrace})"));
            capture("99-failure");
        } catch (Exception diagnostic) {
            Log.e("OwlFlyStoreAssets", "Unable to collect failure screenshot", diagnostic);
        }
        fail("WebView condition did not become true: " + predicate);
    }

    private void tap(ActivityScenario<MainActivity> scenario, String selector) throws Exception {
        // Observe the real pointer sequence without changing application behavior.
        evaluate(scenario, "(()=>{window.__owlflyTapTrace=[];for(const name of ['pointerdown','pointerup','click'])" +
            "document.addEventListener(name,e=>window.__owlflyTapTrace.push([name,e.target.id,e.clientX,e.clientY]),{capture:true,once:true});return true;})()");
        // Resolve actual rendered coordinates and send a native touch, not a scripted click.
        JSONArray rect = new JSONArray(evaluate(scenario,
            "(()=>{const e=document.querySelector('" + selector + "');" +
            "const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;" +
            "return [x,y,innerWidth,r.width,r.height,!!document.elementFromPoint(x,y)?.closest('" + selector + "')];})()"));
        assertTrue("Target visible and unobstructed: " + selector, rect.getBoolean(5));
        assertTrue("Target has positive size", rect.getDouble(3) > 0 && rect.getDouble(4) > 0);
        if ("#privacyLink".equals(selector)) assertTrue("Privacy touch height", rect.getDouble(4) >= 44);
        int[] location = new int[2];
        float[] scale = new float[1];
        scenario.onActivity(activity -> {
            WebView view = activity.getBridge().getWebView();
            view.getLocationOnScreen(location);
            scale[0] = (float)(view.getWidth() / rect.optDouble(2));
        });
        float x = location[0] + (float)rect.getDouble(0) * scale[0];
        float y = location[1] + (float)rect.getDouble(1) * scale[0];
        Log.i("OwlFlyStoreAssets", "Native touch " + selector + " css=" + rect + " webOrigin=" +
            location[0] + "," + location[1] + " scale=" + scale[0] + " screen=" + x + "," + y);
        long down = SystemClock.uptimeMillis();
        MotionEvent press = MotionEvent.obtain(down, down, MotionEvent.ACTION_DOWN, x, y, 0);
        press.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        instrumentation.sendPointerSync(press);
        press.recycle();
        SystemClock.sleep(70);
        MotionEvent release = MotionEvent.obtain(down, SystemClock.uptimeMillis(), MotionEvent.ACTION_UP, x, y, 0);
        release.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        instrumentation.sendPointerSync(release);
        release.recycle();
    }

    private void capture(String name) throws Exception {
        Bitmap shot = instrumentation.getUiAutomation().takeScreenshot();
        assertNotNull("Actual Android screen capture", shot);
        try {
            assertTrue("Store screenshot resolution", Math.min(shot.getWidth(), shot.getHeight()) >= 320);
            // Android screen pixels are opaque; encode an RGB PNG for Play.
            shot.setHasAlpha(false);
            File dir = new File(instrumentation.getTargetContext().getFilesDir(), "store-review");
            assertTrue(dir.isDirectory() || dir.mkdirs());
            // Only announce a complete, closed PNG; the host can collect it while this test is running.
            File pending = new File(dir, name + ".pending");
            File complete = new File(dir, name + ".png");
            try (FileOutputStream file = new FileOutputStream(pending)) {
                assertTrue(shot.compress(Bitmap.CompressFormat.PNG, 100, file));
            }
            assertTrue("Publish complete screenshot", pending.renameTo(complete));
            Log.i("OwlFlyStoreAssets", "CAPTURE " + name);
        } finally {
            shot.recycle();
        }
    }

    @Test public void privacyAndStoreScreens() throws Exception {
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            String menuReady = "document.querySelector('#startBtn') && " +
                "document.querySelector('#privacyLink') && !document.querySelector('#menu').classList.contains('hidden') && " +
                "document.querySelector('#brandIntro')?.classList.contains('hidden')";
            waitFor(scenario, menuReady);
            // Wait for the compositor after the intro and for native insets to settle.
            SystemClock.sleep(300);
            capture("00-before-privacy");
            tap(scenario, "#privacyLink");
            waitFor(scenario, "location.pathname.endsWith('/privacy.html') && document.querySelector('h1')?.textContent === 'Privacy Policy'");
            assertTrue("Privacy policy loaded from the local app origin",
                "true".equals(evaluate(scenario, "location.hostname === 'localhost'")));
            tap(scenario, "header a");
            waitFor(scenario, menuReady);
            android.util.Log.i("OwlFlyStoreAssets", "PASS local privacy policy opened and returned to menu");
            waitFor(scenario, "document.querySelector('.menuFlightTrack')?.classList.contains('flightReady') && document.querySelector('.twilightWordmark')?.naturalWidth > 0");
            String motionState = evaluate(scenario,
                "(()=>{const owl=document.querySelector('.menuFlightOwl'),track=document.querySelector('.menuFlightTrack');" +
                "const r=owl.getBoundingClientRect();return [matchMedia('(prefers-reduced-motion: reduce)').matches," +
                "getComputedStyle(track).animationName,r.left,r.right,innerWidth];})()");
            android.util.Log.i("OwlFlyStoreAssets", "WebView motion and owl bounds: " + motionState);
            // A static owl in the user's reduced-motion mode is also a real, valid menu.
            // Require the actual sprite to be within the viewport, not a specific animation timestamp.
            waitFor(scenario, "(()=>{const r=document.querySelector('.menuFlightOwl').getBoundingClientRect();return r.width>0 && r.left>=0 && r.right<=innerWidth && r.bottom<=innerHeight;})()");
            capture("01-menu");
            // Observe the real ready prompt draw calls, just as the browser smoke
            // test does. Do not change the output, timing, physics or score.
            evaluate(scenario, "(()=>{window.__owlflyStoreTrace=[];const p=CanvasRenderingContext2D.prototype,f=p.fillText;" +
                "p.fillText=function(label,...args){if(this.canvas.id==='game'&&['Tap to start','GO!'].includes(String(label))){" +
                "const t=window.__owlflyStoreTrace;if(t[t.length-1]!==String(label))t.push(String(label));}return f.call(this,label,...args);};return true;})()");
            tap(scenario, "#startBtn");
            waitFor(scenario, "document.querySelector('#journeyEndless') && !document.querySelector('#journeyPanel').classList.contains('hidden')");
            tap(scenario, "#journeyEndless");
            waitFor(scenario, "document.querySelector('#flightMenuBtn') && !document.querySelector('#hud').classList.contains('hidden') && document.querySelector('#menu').classList.contains('hidden') && window.__owlflyStoreTrace.includes('Tap to start')");
            capture("02-countdown");
            Log.i("OwlFlyStoreAssets", "PASS Fly entered ready state");
            SystemClock.sleep(3600);
            assertEquals("Ready does not start automatically", "false", evaluate(scenario, "window.__owlflyStoreTrace.includes('GO!')"));
            tap(scenario, "#game");
            waitFor(scenario, "window.__owlflyStoreTrace.includes('GO!')");
            // Keep the owl airborne long enough for the first obstacles to enter.
            for (int i = 0; i < 4; i++) {
                tap(scenario, "#game");
                SystemClock.sleep(480);
            }
            capture("03-flight");
            Log.i("OwlFlyStoreAssets", "PASS gameplay received native touches");
            // Let the round end naturally; automatic restart must produce a new ready state.
            waitFor(scenario, "window.__owlflyStoreTrace.lastIndexOf('Tap to start') > window.__owlflyStoreTrace.indexOf('GO!')");
            capture("04-restart");
            Log.i("OwlFlyStoreAssets", "PASS automatic restart waits for player");
            tap(scenario, "#flightMenuBtn");
            waitFor(scenario, menuReady);
            Log.i("OwlFlyStoreAssets", "PASS Home returned to menu");
        }
    }
}
