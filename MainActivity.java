package kr.hanwoo.insight.sgs7640;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.*;
import android.widget.*;
import android.view.*;
import android.graphics.Color;
import android.os.Build;
public class MainActivity extends Activity {
 static final String HOME="https://sgs7640.github.io/hanwoo-ai-insight/";
 WebView web; LinearLayout root; TextView error;
 boolean internal(Uri u){return "https".equals(u.getScheme()) && "sgs7640.github.io".equals(u.getHost()) && u.getPort()==-1 && u.getPath()!=null && u.getPath().startsWith("/hanwoo-ai-insight/");}
 boolean route(Uri u){if(internal(u))return false; if("https".equals(u.getScheme())||"http".equals(u.getScheme())){try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception e){Toast.makeText(this,"브라우저를 열 수 없습니다",Toast.LENGTH_SHORT).show();}}return true;}
 @Override public void onCreate(Bundle b){super.onCreate(b);root=new LinearLayout(this);root.setOrientation(1);root.setBackgroundColor(Color.rgb(8,127,101));getWindow().setStatusBarColor(Color.rgb(8,127,101));getWindow().getDecorView().setSystemUiVisibility(0);root.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i.consumeSystemWindowInsets();}); error=new TextView(this);error.setText("연결 실패 · 여기를 눌러 다시 시도");error.setPadding(24,24,24,24);error.setVisibility(View.GONE);root.addView(error);web=new WebView(this);root.addView(web,new LinearLayout.LayoutParams(-1,0,1));setContentView(root);error.setOnClickListener(v->{error.setVisibility(View.GONE);web.loadUrl(HOME);});WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);web.setWebChromeClient(new WebChromeClient());web.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return r.isForMainFrame() && route(r.getUrl());}@Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame())error.setVisibility(View.VISIBLE);}});if(b==null||web.restoreState(b)==null)web.loadUrl(HOME);}
 @Override protected void onSaveInstanceState(Bundle b){web.saveState(b);super.onSaveInstanceState(b);}
 @Override public void onBackPressed(){web.evaluateJavascript("(function(){var d=document.querySelector('dialog[open]');if(d){d.close();return true;}return false;})()", result->{if("true".equals(result))return;if(web.canGoBack())web.goBack();else new android.app.AlertDialog.Builder(this).setMessage("앱을 종료할까요?").setNegativeButton("취소",null).setPositiveButton("종료",(d,w)->finish()).show();});}
}
