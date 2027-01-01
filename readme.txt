=== VK Blocks ===
Contributors: vektor-inc,kurudrive,naoki0h,nc30,una9,kaorock72,rickaddison7634,mimitips,mthaichi,shimotomoki,sysbird,chiakikouno,doshimaf,mtdkei
Donate link:
Tags: Gutenberg,FAQ,alert
Requires at least: 6.6
Tested up to: 7.2
Stable tag: 1.135.1
Requires PHP: 7.4
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

This is a plugin that extends Gutenberg's blocks.

== Description ==

This is a plugin that extends Gutenberg's blocks.

[Blocks]
* Alert
* Balloon
* Border Box
* Button
* Classic FAQ
* New FAQ
* Flow
* Heading (not recommended)
* Icon
* Icon Outer
* Page Content
* PR Blocks (not recommended)
* PR Content (not recommended)
* Responsive Spacer
* Staff (not recommended)
* Page list from ancestor
* Slider
* Visual Embed
* Accordion [ Pro ]
* Animation [ Pro ]
* Archive list [ Pro ]
* Blog Card [ Pro ]
* Breadcrumb [ Pro ]
* Button Outer [ Pro ]
* Card [ Pro ] (not recommended)
* Category Badge [ Pro ]
* Child page list [ Pro ]
* Dynamic Text ( Post Type name / Ancestor Page name ) [ Pro ]
* Fixed Display [ Pro ]
* Icon Card [ Pro ] (not recommended)
* Post list [ Pro ]
* Post list Slider [ Pro ]
* New Badge [ Pro ]
* Selected Post List [ Pro ]
* Step [ Pro ]
* Tab [ Pro ]
* Table of Contents [ Pro ]
* Taxonomy [ Pro ]
* Timeline [ Pro ]
* Grid Column [ Pro ]
* Grid Column Card [ Pro ]
* Outer [ Pro ]

[Extensions]
* Hidden extension
* Highlighter
* Inline Font Size
* Margin extension
* Nowrap
* Responsive BR
* Columns direction
* Custom CSS [ Pro ]
* Link toolbar

[ Settings ]
* Balloon
* Custom Format [ Pro ]
* Custom Block Style [ Pro ]
* Common Margin
* Load Separate
* FAQ Block [ Pro ]
* Custom CSS [ Pro ]
* Block Manager
* Block Style Manager

[ Tools ]
* Import Export

[ Editing and correction ]

The source code of this plugin is below.
https://github.com/vektor-inc/vk-blocks

== Installation ==

This section describes how to install the plugin and get it working.

e.g.

1. Upload `plugin-name.php` to the `/wp-content/plugins/` directory
1. Activate the plugin through the 'Plugins' menu in WordPress

== Frequently Asked Questions ==

= What should I know about Post List / Post List Slider filters (Pro)? =
The search keyword is a fixed filter; it does not add a search field to the site.
A keyword makes WordPress treat the block query as a search (is_search()), so themes or search plugins may affect its results.
Once a keyword is saved, the post containing the block may appear in its own results, because block settings are saved in the post content and WordPress searches it (the same as the core Query Loop block). In that case, turn on "Ignore this post".
The parent filter displays only direct children of one hierarchical post type exposed through REST. To sort child pages by Page Order (menu_order), use the existing Child page list block.


== Screenshots ==

1. VK Blocks can be selected from the VK Blocks Panel.
1. VK Blocks examples.

== Changelog ==

= 1.135.1 =
[ Bug Fix ][ FAQ Block ][ Classic FAQ Block ] Fixed questions and answers showing a block error in the editor after the display language or translation changed. Screen reader labels now follow the site language, and are also added to FAQs saved without them.
[ Bug Fix ][ Card (Pro) ][ Grid Column Card (Pro) ] Fixed saved posts being marked as modified on opening without edits, and Card block IDs changing when script debugging is enabled.

= 1.135.0 =
[ Bug Fix ][ Post List Slider (Pro) ] Fixed top and bottom margin classes being applied to both the slider and its cards, which doubled the space. After updating, the top space is halved and the bottom space usually gets smaller on sites using them; with an XXS, XS or SM bottom margin, the space below the cards may grow by up to 24px.
[ Bug Fix ][ Card (Pro) ] Fixed card image links having no accessible name for screen readers.
[ Bug Fix ][ Dynamic Text (Pro) ] Fixed the "Vertical writing" setting label being translated as "Vertical align" in the Japanese block editor.
[ Security Fix ][ Page Content Block ] Respect post type visibility when displaying content and explain unavailable content in the editor. Content from post types that site visitors cannot view is no longer displayed; use the `vk_blocks_is_post_type_viewable` filter to allow these post types if needed.
[ Security Fix ][ Dynamic Text Block (Pro) ][ Button Block ] Respect post password protection when displaying custom field values and links.
[ Security Fix ][ REST API ] Respect post permissions when retrieving term information.
[ Other ] Resolved errors reported by the Plugin Check plugin and moved the changelog of version 1.134.0 and earlier to changelog.txt.

= 1.134.1 =
[ Bug Fix ][ Icon Block ] Fixed an issue in the free version where the notice shown after pasting a color to the icons in an Icon Outer block was not translated.

For the changelog of version 1.134.0 and earlier, please see changelog.txt in the plugin folder, or https://github.com/vektor-inc/vk-blocks/blob/master/changelog.txt
