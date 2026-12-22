package za.co.braaicast.app;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * Two things the page can't do by itself inside the app:
 * open a Braaicast link someone tapped (say in WhatsApp), and share a photo with its words.
 */
@CapacitorPlugin(name = "Braai")
public class BraaiPlugin extends Plugin {

    // Runs for the link that started the app and for links tapped while it is open.
    // The event waits until the page is ready to listen.
    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction()) || intent.getData() == null) return;
        // Reopened from the recent apps list: that link was already shown.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        JSObject data = new JSObject();
        data.put("url", intent.getData().toString());
        notifyListeners("link", data, true);
    }

    // { image: base64 JPEG, text }: straight to WhatsApp, or the phone's share menu without it.
    @PluginMethod
    public void sharePhoto(PluginCall call) {
        String image = call.getString("image");
        String text = call.getString("text", "");
        if (image == null) {
            call.reject("No image");
            return;
        }
        try {
            File dir = new File(getContext().getCacheDir(), "shared");
            if (!dir.exists() && !dir.mkdirs()) throw new IOException("No folder");
            File file = new File(dir, "braai.jpg");
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(Base64.decode(image, Base64.DEFAULT));
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("image/jpeg");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.putExtra(Intent.EXTRA_TEXT, text);
            send.setClipData(ClipData.newRawUri("", uri));
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            String whatsapp = installed("com.whatsapp") ? "com.whatsapp" : installed("com.whatsapp.w4b") ? "com.whatsapp.w4b" : null;
            if (whatsapp != null) send.setPackage(whatsapp);
            getActivity().startActivity(whatsapp != null ? send : Intent.createChooser(send, null));
            call.resolve();
        } catch (IOException | IllegalArgumentException | ActivityNotFoundException e) {
            call.reject("Could not share the photo", e);
        }
    }

    private boolean installed(String name) {
        try {
            getContext().getPackageManager().getPackageInfo(name, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }
}
