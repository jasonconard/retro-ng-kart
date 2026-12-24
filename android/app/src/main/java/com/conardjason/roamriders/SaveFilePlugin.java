package com.conardjason.roamriders;

import android.content.Intent;
import android.net.Uri;

import androidx.core.content.FileProvider;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

/**
 * The save given to another app (files, mail…), the player's choice: a web view does
 * not download files.
 */
@CapacitorPlugin(name = "SaveFile")
public class SaveFilePlugin extends Plugin {

    @PluginMethod
    public void share(PluginCall call) {
        // (the name only: no path out of the cache)
        File file = new File(
            getContext().getCacheDir(),
            new File(call.getString("name", "roam-riders.json")).getName());
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(call.getString("text", "").getBytes(StandardCharsets.UTF_8));
        } catch (IOException error) {
            call.reject(error.getMessage());
            return;
        }
        Uri uri = FileProvider.getUriForFile(
            getContext(), getContext().getPackageName() + ".fileprovider", file);
        Intent send = new Intent(Intent.ACTION_SEND)
            .setType("application/json")
            .putExtra(Intent.EXTRA_STREAM, uri)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        getActivity().startActivity(Intent.createChooser(send, null));
        call.resolve();
    }
}
