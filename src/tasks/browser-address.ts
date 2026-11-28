// Read-only UI Automation query. An address echoed by Scrape or a link in the
// page's DOM does not prove which URL is open in the foreground browser.
export const browserAddressCommand = `
Add-Type -AssemblyName UIAutomationClient
Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public class WorkForeground{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();}'
$handle=[WorkForeground]::GetForegroundWindow()
$root=[System.Windows.Automation.AutomationElement]::FromHandle($handle)
$condition=New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Edit)
$edits=$root.FindAll([System.Windows.Automation.TreeScope]::Descendants,$condition)
$url=$null
foreach($edit in $edits){
  $name=$edit.Current.Name
  if($name -in @('地址和搜索栏','地址和搜索列','Address and search bar','Search or enter address','搜索或输入网址')){
    $pattern=$null
    if($edit.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern,[ref]$pattern)){$url=$pattern.Current.Value;break}
  }
}
@{url=$url;handle=$handle.ToInt64();title=$root.Current.Name}|ConvertTo-Json -Compress
`;
