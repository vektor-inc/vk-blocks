<?php

class VK_UnitTestCase extends WP_UnitTestCase {

    /**
     * Set Current User
     *
     * @param string $role
     * @return void
     */
    function set_current_user( $role ) {
        $user = $this->factory()->user->create_and_get( array(
            'role' => $role,
        ) );

        /*
        * Set $user as the current user
        */
        wp_set_current_user( $user->ID, $user->user_login );

        return $user;
        
    } 

    /**
     * Skip the test when a page cannot fetch a linked site while rendering (a test that expects such a fetch cannot pass).
     * 表示の途中でリンク先を取得できない環境では、テストを省略する（表示の途中の取得を前提にしたテストは通らない）。
     *
     * Without cURL that supports SSL, VK_Blocks_Blog_Card::can_limit_whole_fetch_time() is false and rendering does not fetch,
     * as designed. The same check as that method is used.
     * SSL に対応した cURL がないと VK_Blocks_Blog_Card::can_limit_whole_fetch_time() が false になり、
     * 表示の途中では仕様どおり取得しない。判定は、そのメソッドと同じ式を使う。
     *
     * @return void
     */
    protected function skip_if_cannot_limit_whole_fetch_time() {
        if ( ! WpOrg\Requests\Transport\Curl::test( array( WpOrg\Requests\Capability::SSL => true ) ) ) {
            $this->markTestSkipped( 'Rendering does not fetch a linked site without cURL that supports SSL. SSL に対応した cURL がないと、表示の途中でリンク先を取得しないため、このテストは省略する。' );
        }
    }
}